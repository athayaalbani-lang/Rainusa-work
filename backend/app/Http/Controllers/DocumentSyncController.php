<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DocumentSyncController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $token = config('services.rainusa.token');
        abort_unless(is_string($token) && strlen($token) >= 32
            && hash_equals($token, (string) $request->bearerToken()), 401);

        $data = $request->validate([
            'session' => 'sometimes|required|string|alpha_dash:ascii|max:80',
            'editor' => 'required_with:session|string|max:120',
            'editing' => 'nullable|string|alpha_dash:ascii|max:100',
            'known' => 'present|array',
            'known.*' => 'integer|min:0',
            'changes' => 'present|array|max:50',
            'changes.*.id' => 'required|string|distinct|regex:/^[a-zA-Z0-9_-]{1,100}$/',
            'changes.*.revision' => 'required|integer|min:0',
            'changes.*.payload' => 'present|nullable|array',
        ]);
        $changes = collect($data['changes'])->sortBy('id');
        foreach ($changes as $change) {
            $doc = $change['payload'];
            if ($doc !== null) {
                abort_unless(($doc['id'] ?? null) === $change['id']
                    && in_array($doc['type'] ?? '', ['invoice','quote','letter','delivery'], true)
                    && is_array($doc['items'] ?? null) && is_string($doc['updated'] ?? null), 422);
            }
        }

        $session = $data['session'] ?? null;
        $editing = $session ? ($data['editing'] ?? null) : null;
        $release = ['editor_session'=>null, 'editor_name'=>null, 'editor_until'=>null];
        // An atomic compare-and-swap keeps stale devices from replacing newer edits.
        $accepted = DB::transaction(function () use ($changes, $session, $editing, $release, $data) {
            if ($session) {
                DB::table('documents')->where('editor_session', $session)
                    ->when($editing, fn ($query) => $query->where('id', '!=', $editing))
                    ->update($release);
            }
            $accepted = [];
            foreach ($changes as $change) {
                $id = $change['id'];
                $rev = (int) $change['revision'];
                $doc = $change['payload'];
                $values = [
                    'revision' => $rev + 1,
                    'payload' => $doc === null ? null : json_encode($doc, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ];
                if ($doc === null) {
                    $values += $release;
                }
                if ($rev === 0) {
                    $written = DB::table('documents')->insertOrIgnore($values + ['id'=>$id, 'created_at'=>now()]);
                } else {
                    $written = DB::table('documents')->where('id', $id)->where('revision', $rev)
                        ->where(function ($query) use ($session) {
                            $query->whereNull('editor_session')->orWhere('editor_until', '<=', now());
                            if ($session) {
                                $query->orWhere('editor_session', $session);
                            }
                        })->update($values);
                }
                if ($written) {
                    $accepted[$id] = $rev+1;
                } else {
                    // Retrying after a lost response is safe, including a deletion.
                    $row = DB::table('documents')->where('id', $id)->lockForUpdate()->first();
                    if ($row && $row->revision == $rev+1 && json_decode($row->payload ?? 'null', true) == $doc) {
                        $accepted[$id] = $rev+1;
                    }
                }
            }
            if ($editing) {
                DB::table('documents')->where('id', $editing)->whereNotNull('payload')
                    ->where(fn ($query) => $query->whereNull('editor_session')
                        ->orWhere('editor_session', $session)->orWhere('editor_until', '<=', now()))
                    ->update(['editor_session'=>$session, 'editor_name'=>$data['editor'],
                        'editor_until'=>now()->addSeconds(45)]);
            }
            return $accepted;
        }, 3);

        $known = $accepted + $data['known'];
        $ids = DB::table('documents')->pluck('revision', 'id')
            ->filter(fn ($rev, $id) => ($known[$id] ?? 0) != $rev)->keys();
        $updates = DB::table('documents')->whereIn('id', $ids)->get()
            ->map(fn ($row) => ['id'=>$row->id, 'revision'=>(int) $row->revision,
                'payload'=>json_decode($row->payload ?? 'null', true)]);
        $editors = DB::table('documents')->where('editor_until', '>', now())
            ->where('editor_session', '!=', $session)->pluck('editor_name', 'id');
        return response()->json(['editors'=>(object) $editors, 'accepted'=>(object) $accepted, 'updates'=>$updates])
            ->header('Cache-Control', 'no-store');
    }
}
