
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(AgrinestBle.class);
        super.onCreate(savedInstanceState);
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
