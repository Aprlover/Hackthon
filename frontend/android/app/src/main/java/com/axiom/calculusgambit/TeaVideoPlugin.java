package com.axiom.calculusgambit;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "TeaVideo")
public class TeaVideoPlugin extends Plugin {
    // Request only the public short-code redirect, never an arbitrary URL or the target page.
    @PluginMethod
    public void resolve(PluginCall call) {
        String code = call.getString("code");
        if (code == null || !code.matches("[A-Za-z0-9_-]{2,32}")) {
            call.reject("无效的短链接");
            return;
        }
        getBridge().execute(() -> {
            HttpsURLConnection conn = null;
            try {
                conn = (HttpsURLConnection) new URL("https://b23.tv/" + code).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.getResponseCode();
                URL dest = new URL(conn.getHeaderField("Location"));
                if (!"https".equals(dest.getProtocol()) || !dest.getHost().endsWith(".bilibili.com")) {
                    call.reject("链接未指向哔哩哔哩视频");
                    return;
                }
                JSObject data = new JSObject();
                data.put("url", dest.toString());
                call.resolve(data);
            } catch (Exception ex) {
                call.reject("无法解析短链接");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
