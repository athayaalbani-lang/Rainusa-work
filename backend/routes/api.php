<?php

use App\Http\Controllers\DocumentSyncController;
use Illuminate\Support\Facades\Route;

Route::post('sync', DocumentSyncController::class)->middleware('throttle:120,1');
