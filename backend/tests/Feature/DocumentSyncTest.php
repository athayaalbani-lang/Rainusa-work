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

    public function test_edit_lease_blocks_second_device_until_release_or_expiry(): void
    {
        $token = bin2hex(random_bytes(32));
        config(['services.rainusa.token'=>$token]);
        $this->withToken($token);
        $sync = fn ($session, $editing, $changes = []) => $this->postJson('/api/sync', [
            'session'=>$session, 'editor'=>$session, 'editing'=>$editing, 'known'=>[], 'changes'=>$changes,
        ])->assertOk();
        $create = ['id'=>'a','revision'=>0,'payload'=>['id'=>'a','type'=>'quote','updated'=>'now','items'=>[]]];
        $delete = ['id'=>'a','revision'=>1,'payload'=>null];
        $sync('one','a',[$create])->assertJsonPath('accepted.a',1);
        $sync('two','a',[$delete])->assertJsonPath('editors.a','one')->assertJsonCount(0,'accepted');
        $sync('one',null);
        $sync('two','a')->assertJsonCount(0,'editors');
        $sync('one','a')->assertJsonPath('editors.a','two');
        $this->travel(46)->seconds();
        $sync('one',null,[$delete])->assertJsonPath('accepted.a',2);
    }
}
