
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(AgrinestBle.class);
        registerPlugin(AgrinestLocation.class);
        registerPlugin(ClimateSpeech.class);
        super.onCreate(savedInstanceState);
        locationResolution = registerForActivityResult(
            new androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult(),
            result -> finishLocationRequest(result.getResultCode() == android.app.Activity.RESULT_OK && locationEnabled()));
        locationSettings = registerForActivityResult(
            new androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult(),
            result -> finishLocationRequest(locationEnabled()));
        // Capacitor SystemBars is the single owner of safe-area insets.
        androidx.activity.EdgeToEdge.enable(this);
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            private boolean dispatchPending;
            private boolean previewProgressLogged;

            private android.webkit.WebView workspaceView() {
                return getBridge() == null ? null : getBridge().getWebView();
            }

            private void resetPreview() {
                android.webkit.WebView view = workspaceView();
                if (view == null) return;
                view.setTranslationX(0f);
                view.setScaleX(1f);
                view.setScaleY(1f);
            }

            @Override
            public void handleOnBackStarted(androidx.activity.BackEventCompat event) {
                previewProgressLogged = false;
                resetPreview();
                android.util.Log.d("AgrinestNavigation", "Predictive back started");
            }

            @Override
            public void handleOnBackProgressed(androidx.activity.BackEventCompat event) {
                if (dispatchPending) return;
                android.webkit.WebView view = workspaceView();
                if (view == null) return;
                float progress = Math.max(0f, Math.min(1f, event.getProgress()));
                if (progress > 0f && !previewProgressLogged) {
                    previewProgressLogged = true;
                    android.util.Log.d("AgrinestNavigation", "Predictive back progressed");
                }
                // Respect the platform animation preference. This is purely visual:
                // history, forms and equipment remain unchanged until commit.
                if (android.os.Build.VERSION.SDK_INT >= 26 && !android.animation.ValueAnimator.areAnimatorsEnabled()) return;
                float direction = event.getSwipeEdge() == androidx.activity.BackEventCompat.EDGE_LEFT ? 1f : -1f;
                view.setTranslationX(direction * view.getWidth() * 0.045f * progress);
                view.setScaleX(1f - 0.035f * progress);
                view.setScaleY(1f - 0.035f * progress);
            }

            @Override
            public void handleOnBackCancelled() {
                resetPreview();
                android.webkit.WebView view = workspaceView();
                if (view != null) {
                    boolean restored = view.getTranslationX() == 0f && view.getScaleX() == 1f && view.getScaleY() == 1f;
                    android.util.Log.d("AgrinestNavigation", "Predictive back cancelled restored=" + restored + " progressed=" + previewProgressLogged);
                    view.evaluateJavascript("document.dispatchEvent(new CustomEvent('agrinest:native-back-cancelled'))", null);
                }
            }

            @Override
            public void handleOnBackPressed() {
                resetPreview();
                if (dispatchPending) return;
                android.webkit.WebView webView = getBridge() == null ? null : getBridge().getWebView();
                if (webView == null) {
                    defaultBack();
                    return;
                }
                // The shared workspace owns same-document history and open dialogs.
                // WebView.canGoBack()/goBack() are not the workspace history contract.
                dispatchPending = true;
                webView.evaluateJavascript(
                    "!document.dispatchEvent(new CustomEvent('agrinest:native-back', {cancelable: true}))",
                    handled -> {
                        dispatchPending = false;
                        android.util.Log.d("AgrinestNavigation", "Workspace back handled=" + handled);
                        if (!"true".equals(handled) && !isFinishing() && !isDestroyed()) defaultBack();
                    }
                );
            }

            private void defaultBack() {
                setEnabled(false);
                try { getOnBackPressedDispatcher().onBackPressed(); }
                finally { setEnabled(true); }
            }
        });
    }


    // Platform-owned, opt-in location settings resolution; never obtains coordinates.
    @com.getcapacitor.annotation.CapacitorPlugin(name = "AgrinestLocation")
    public static class AgrinestLocation extends com.getcapacitor.Plugin {
        @com.getcapacitor.PluginMethod
        public void ensureEnabled(com.getcapacitor.PluginCall call) {
            if (!(getActivity() instanceof MainActivity)) {
                call.reject("Location activity unavailable");
                return;
            }
            MainActivity activity = (MainActivity) getActivity();
            activity.runOnUiThread(() -> activity.requestLocationEnabled(call));
        }
    }

    private com.getcapacitor.PluginCall pendingLocationRequest;
    private androidx.activity.result.ActivityResultLauncher<androidx.activity.result.IntentSenderRequest> locationResolution;
    private androidx.activity.result.ActivityResultLauncher<android.content.Intent> locationSettings;

    private boolean locationEnabled() {
        android.location.LocationManager manager =
            (android.location.LocationManager) getSystemService(android.content.Context.LOCATION_SERVICE);
        if (manager == null) return false;
        try {
            if (android.os.Build.VERSION.SDK_INT >= 28) return manager.isLocationEnabled();
            return manager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER)
                || manager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER);
        } catch (RuntimeException error) { return false; }
    }

    private void finishLocationRequest(boolean enabled) {
        com.getcapacitor.PluginCall pending = pendingLocationRequest;
        pendingLocationRequest = null;
        if (pending == null) return;
        com.getcapacitor.JSObject result = new com.getcapacitor.JSObject();
        result.put("enabled", enabled);
        pending.resolve(result);
    }

    private void openSystemLocationSettings() {
        // Devices without Google Play services use the system's own settings page.
        try {
            locationSettings.launch(new android.content.Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } catch (RuntimeException error) { finishLocationRequest(false); }
    }

    private void requestLocationEnabled(com.getcapacitor.PluginCall call) {
        if (pendingLocationRequest != null || isFinishing() || isDestroyed()) {
            call.reject("Location request unavailable");
            return;
        }
        pendingLocationRequest = call;
        if (locationEnabled()) { finishLocationRequest(true); return; }
        try {
            com.google.android.gms.location.LocationRequest request =
                new com.google.android.gms.location.LocationRequest.Builder(
                    com.google.android.gms.location.Priority.PRIORITY_HIGH_ACCURACY, 10000L).build();
            com.google.android.gms.location.LocationSettingsRequest settings =
                new com.google.android.gms.location.LocationSettingsRequest.Builder()
                    .addLocationRequest(request).setAlwaysShow(true).build();
            com.google.android.gms.location.LocationServices.getSettingsClient(this)
                .checkLocationSettings(settings)
                .addOnSuccessListener(this, result -> finishLocationRequest(locationEnabled()))
                .addOnFailureListener(this, error -> {
                    if (pendingLocationRequest == null) return;
                    if (error instanceof com.google.android.gms.common.api.ResolvableApiException) {
                        try {
                            android.app.PendingIntent resolution =
                                ((com.google.android.gms.common.api.ResolvableApiException) error).getResolution();
                            locationResolution.launch(new androidx.activity.result.IntentSenderRequest.Builder(resolution).build());
                        } catch (RuntimeException unavailable) { openSystemLocationSettings(); }
                    } else { openSystemLocationSettings(); }
                });
        } catch (RuntimeException unavailable) { openSystemLocationSettings(); }
    }

    // Delegate microphone access to the user's system speech activity.
    @com.getcapacitor.annotation.CapacitorPlugin(name = "ClimateSpeech")
    public static class ClimateSpeech extends com.getcapacitor.Plugin {
        private android.speech.tts.TextToSpeech engine;
        private com.getcapacitor.PluginCall speaking;
        private boolean ready;
        private long sequence;
        private final android.os.Handler ui = new android.os.Handler(android.os.Looper.getMainLooper());

        @com.getcapacitor.PluginMethod
        public void listen(com.getcapacitor.PluginCall call) {
            ui.post(() -> {
                stopPlayback();
                android.content.Intent intent = new android.content.Intent(
                    android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "fa-IR"));
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(android.speech.RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                try {
                    startActivityForResult(call, intent, "recognized");
                } catch (RuntimeException error) {
                    call.reject("recognition_unavailable");
                }
            });
        }

        @com.getcapacitor.annotation.ActivityCallback
        private void recognized(com.getcapacitor.PluginCall call, androidx.activity.result.ActivityResult result) {
            if (call == null) return;
            android.content.Intent data = result.getData();
            java.util.ArrayList<String> words = data == null ? null :
                data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if (result.getResultCode() != android.app.Activity.RESULT_OK || words == null || words.isEmpty()) {
                call.reject("no_speech");
                return;
            }
            com.getcapacitor.JSObject value = new com.getcapacitor.JSObject();
            value.put("text", words.get(0));
            call.resolve(value);
        }

        private void finishSpeech(String id, boolean success) {
            ui.post(() -> {
                if (speaking == null || !Long.toString(sequence).equals(id)) return;
                com.getcapacitor.PluginCall call = speaking;
                speaking = null;
                if (success) call.resolve();
                else call.reject("voice_unavailable");
            });
        }

        private void playPending() {
            if (speaking == null || !ready) return;
            String id = Long.toString(sequence);
            java.util.Locale locale = java.util.Locale.forLanguageTag(speaking.getString("lang", "fa-IR"));
            if (engine.setLanguage(locale) < android.speech.tts.TextToSpeech.LANG_AVAILABLE ||
                engine.speak(speaking.getString("text", ""), android.speech.tts.TextToSpeech.QUEUE_FLUSH,
                             null, id) == android.speech.tts.TextToSpeech.ERROR) {
                finishSpeech(id, false);
            }
        }

        @com.getcapacitor.PluginMethod
        public void speak(com.getcapacitor.PluginCall call) {
            ui.post(() -> {
                stopPlayback();
                speaking = call;
                if (engine != null) {
                    playPending();
                    return;
                }
                engine = new android.speech.tts.TextToSpeech(getContext(), status -> ui.post(() -> {
                    if (engine == null) return;
                    if (status != android.speech.tts.TextToSpeech.SUCCESS) {
                        engine.shutdown();
                        engine = null;
                        finishSpeech(Long.toString(sequence), false);
                        return;
                    }
                    engine.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                        @Override public void onStart(String id) {}
                        @Override public void onDone(String id) { finishSpeech(id, true); }
                        @Override public void onError(String id) { finishSpeech(id, false); }
                        @Override public void onStop(String id, boolean interrupted) { finishSpeech(id, false); }
                    });
                    ready = true;
                    playPending();
                }));
            });
        }

        private void stopPlayback() {
            sequence++;
            if (speaking != null) {
                speaking.reject("cancelled");
                speaking = null;
            }
            if (engine != null && ready) engine.stop();
        }

        @com.getcapacitor.PluginMethod
        public void stop(com.getcapacitor.PluginCall call) {
            ui.post(() -> { stopPlayback(); call.resolve(); });
        }

        @Override protected void handleOnDestroy() {
            stopPlayback();
            ready = false;
            if (engine != null) engine.shutdown();
            engine = null;
        }
    }
