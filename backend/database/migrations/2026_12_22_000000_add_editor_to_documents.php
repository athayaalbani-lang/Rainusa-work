<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->string('editor_session', 80)->nullable()->index();
            $table->string('editor_name', 120)->nullable();
            $table->timestamp('editor_until')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->dropIndex(['editor_session']);
            $table->dropColumn(['editor_session', 'editor_name', 'editor_until']);
        });
    }
};
