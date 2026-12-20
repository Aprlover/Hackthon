package com.axiom.calculusgambit;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(TeaVideoPlugin.class);
        registerPlugin(LocalNotifyPlugin.class);
        super.onCreate(savedInstanceState);

        // Route Android swipe-back & hardware back gestures through the SPA LIFO back stack
        // so swiping back returns to the previous step/modal instead of abruptly exiting the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                        "(function(){return window.__axiomHandleBack?window.__axiomHandleBack():'exit';})()",
                        result -> {
                            if (result == null || result.contains("exit")) {
                                runOnUiThread(() -> finish());
                            }
                        }
                    );
                } else {
                    finish();
                }
            }
        });
    }
}
