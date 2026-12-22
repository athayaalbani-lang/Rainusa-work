<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DocumentSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_sync_requires_a_token(): void
    {
        $this->postJson('/api/sync', [])->assertUnauthorized();
    }

    public function test_two_devices_retry_conflict_and_deletion(): void
    {
        $token = bin2hex(random_bytes(32));
        config(['services.rainusa.token'=>$token]);
        $this->withToken($token);
        $sync = fn ($changes = [], $known = []) =>
            $this->postJson('/api/sync', compact('known', 'changes'))->assertOk();
        $doc = ['id'=>'sample', 'type'=>'quote', 'client'=>'Example', 'updated'=>now()->toISOString(),
            'items'=>[['price'=>'3250000', 'name'=>'Custom', 'qty'=>'2']], 'person8'=>''];
        $new = ['id'=>'sample','revision'=>0,'payload'=>$doc];
        $sync([$new])->assertJsonPath('accepted.sample', 1);
        $sync([$new])->assertJsonPath('accepted.sample', 1);
        $sync()->assertJsonPath('updates.0.payload', $doc);
        $sync([], ['sample'=>1])->assertJsonCount(0,'updates');
        $edit = $new;
        $edit['revision'] = 1;
        $edit['payload']['client'] = 'Second';
        $sync([$edit])->assertJsonPath('accepted.sample', 2);
        $sync([$new], ['sample'=>1])->assertJsonPath('updates.0.payload.client','Second');
        $sync([['id'=>'sample','revision'=>2,'payload'=>null]])->assertJsonPath('accepted.sample', 3);
        $sync([$edit])->assertJsonPath('updates.0.revision',3)->assertJsonPath('updates.0.payload',null);
    }
}
