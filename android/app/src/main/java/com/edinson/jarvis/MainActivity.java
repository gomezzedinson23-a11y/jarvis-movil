package com.edinson.jarvis;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

/**
 * Jarvis: muestra la interfaz que sirve el PC (por Tailscale) y le da "manos" en el celular:
 * voz nativa (reconocimiento y lectura) y acciones (alarmas, apps, llamadas...) mediante window.JarvisAndroid.
 */
public class MainActivity extends Activity {

    static final String HOST = "desktop-k55mm73.tail3d56c8.ts.net";
    static final String SERVIDOR = "https://" + HOST + "/";
    static final int PERMISO_MIC = 1;
    static final int PERMISO_PALABRA = 3;

    private WebView web;
    private SpeechRecognizer oido;
    private TextToSpeech voz;
    private boolean vozLista = false;
    private boolean escucharTrasPermiso = false;
    private volatile String urlActual = "";
    private Acciones acciones;
    private SharedPreferences prefs;
    private boolean paginaLista = false;
    private boolean escucharAlCargar = false; // abierta con "Jarvis" o con el botón de asistente
    private String enviadoPendiente = null;   // WhatsApp enviado mientras la página cargaba

    @Override
    protected void onCreate(Bundle guardado) {
        super.onCreate(guardado);
        getWindow().setStatusBarColor(0xFF05080D);
        getWindow().setNavigationBarColor(0xFF05080D);

        acciones = new Acciones(this);
        prefs = getSharedPreferences(EscuchaService.PREFS, MODE_PRIVATE);
        leerIntent(getIntent());
        // Si el usuario dejó activada la palabra "Jarvis", volver a escuchar (aquí la app está en pantalla: Android lo permite)
        if (prefs.getBoolean("palabra", false) && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                && Settings.canDrawOverlays(this) && !EscuchaService.corriendo()) {
            try { EscuchaService.iniciar(this); } catch (Exception ignorado) { }
        }
        web = new WebView(this);
        web.setBackgroundColor(0xFF05080D);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " JarvisApp/1");

        web.addJavascriptInterface(new Puente(), "JarvisAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icono) {
                urlActual = url == null ? "" : url;
                paginaLista = false;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (!origenValido()) return;
                paginaLista = true;
                if (enviadoPendiente != null) { avisarJs("enviado", enviadoPendiente); enviadoPendiente = null; }
                if (escucharAlCargar) { escucharAlCargar = false; pedirEscuchaJs(); }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u)); // enlaces externos: en el navegador
                } catch (Exception ignorado) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) mostrarSinConexion();
            }
        });

        voz = new TextToSpeech(this, estado -> {
            if (estado != TextToSpeech.SUCCESS) return;
            int r = voz.setLanguage(new Locale("es", "CO"));
            if (r < 0) voz.setLanguage(new Locale("es"));
            voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { avisarJs("habla-inicio", ""); }
                @Override public void onDone(String id) { avisarJs("habla-fin", ""); }
                @Override public void onError(String id) { avisarJs("habla-fin", ""); }
            });
            vozLista = true;
        });

        web.loadUrl(SERVIDOR);
    }

    // ---------- Abierta con "Jarvis", con el botón de asistente o tras enviar un WhatsApp ----------
    private void leerIntent(Intent i) {
        if (i == null) return;
        String accion = i.getAction();
        String enviado = i.getStringExtra("enviado");
        if (enviado != null) {
            i.removeExtra("enviado");
            if (paginaLista) avisarJs("enviado", enviado); else enviadoPendiente = enviado;
        }
        boolean escuchar = i.getBooleanExtra("escuchar", false)
                || Intent.ACTION_ASSIST.equals(accion)
                || "android.intent.action.VOICE_COMMAND".equals(accion);
        if (escuchar) {
            i.removeExtra("escuchar");
            i.setAction(Intent.ACTION_MAIN); // que girar la pantalla no vuelva a disparar la escucha
            if (paginaLista) pedirEscuchaJs(); else escucharAlCargar = true;
        }
    }

    private void pedirEscuchaJs() {
        web.evaluateJavascript("window.jarvisEscuchar && window.jarvisEscuchar()", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        leerIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        EscuchaService.pausar(); // en pantalla el micrófono es para el reconocimiento de voz
    }

    @Override
    protected void onPause() {
        if (oido != null) oido.cancel();
        EscuchaService.reanudar();
        super.onPause();
    }

    // ---------- Palabra "Jarvis" y WhatsApp automático ----------
    private String activarPalabra(boolean activar, String clave) {
        if (!activar) {
            prefs.edit().putBoolean("palabra", false).apply();
            EscuchaService.parar(this);
            return "🔕 Ya no escucho «Jarvis» con la app cerrada.";
        }
        if (clave == null || clave.trim().isEmpty()) return "Falta la clave de Picovoice.";
        prefs.edit().putString("picovoice", clave.trim()).putBoolean("palabra", true).apply();
        ArrayList<String> faltan = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) faltan.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
            faltan.add("android.permission.POST_NOTIFICATIONS");
        if (faltan.contains(Manifest.permission.RECORD_AUDIO)) {
            requestPermissions(faltan.toArray(new String[0]), PERMISO_PALABRA);
            return "Acepta el permiso del micrófono y vuelve a marcar la opción.";
        }
        if (!faltan.isEmpty()) requestPermissions(faltan.toArray(new String[0]), PERMISO_PALABRA);
        if (!Settings.canDrawOverlays(this)) {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            return "Activa «Mostrar sobre otras apps» para Jarvis (se abrió la pantalla) y vuelve a marcar la opción. Lo necesito para abrirme cuando digas «Jarvis».";
        }
        EscuchaService.ultimoError = "";
        EscuchaService.iniciar(this);
        return "👂 Listo: con la app cerrada y el celular desbloqueado, di «Jarvis» y te escucho.";
    }

    private String abrirAjustesAccesibilidad() {
        if (EnviadorWhatsApp.activo(this)) return "✅ El envío automático de WhatsApp ya está activado.";
        startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        return "Busca «Jarvis» en Accesibilidad (a veces está en «Apps instaladas» o «Servicios descargados») y actívalo. "
                + "Si sale «Ajuste restringido»: Ajustes → Apps → Jarvis → ⋮ (arriba a la derecha) → «Permitir ajustes restringidos», y vuelve a intentarlo.";
    }

    /** Pantalla cuando no se llega al PC: lo más común es el PC apagado o Tailscale desconectado. */
    private void mostrarSinConexion() {
        String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='background:#05080d;color:#e6f1f8;font-family:sans-serif;padding:32px;text-align:center'>"
                + "<h2 style='color:#38d6ff;letter-spacing:.3em'>JARVIS</h2>"
                + "<p>No encuentro tu PC.</p>"
                + "<p style='color:#7c8fa1;line-height:1.6'>Revisa que:<br>1. El PC esté encendido y Jarvis en marcha (iniciar-jarvis.cmd).<br>"
                + "2. Tailscale esté <b>conectado</b> en el celular y en el PC.</p>"
                + "<button onclick=\"location.href='" + SERVIDOR + "'\" style='margin-top:20px;background:#38d6ff;border:0;"
                + "border-radius:12px;padding:14px 28px;font-size:16px;font-weight:bold'>Reintentar</button></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    /** Solo la página de Jarvis (nuestro PC) puede usar el puente. */
    private boolean origenValido() {
        try {
            return HOST.equals(Uri.parse(urlActual).getHost());
        } catch (Exception e) {
            return false;
        }
    }

    void avisarJs(String tipo, String texto) {
        runOnUiThread(() -> web.evaluateJavascript(
                "window.jarvisVoz && window.jarvisVoz(" + JSONObject.quote(tipo) + "," + JSONObject.quote(texto == null ? "" : texto) + ")",
                null));
    }

    // ---------- Escuchar (reconocimiento de voz de Android) ----------
    private void empezarEscucha() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            escucharTrasPermiso = true;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISO_MIC);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            avisarJs("error", "no-disponible");
            return;
        }
        if (oido == null) {
            oido = SpeechRecognizer.createSpeechRecognizer(this);
            oido.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) { avisarJs("inicio", ""); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float db) { }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onError(int codigo) { avisarJs("error", String.valueOf(codigo)); }
                @Override public void onResults(Bundle b) { avisarJs("final", primero(b)); }
                @Override public void onPartialResults(Bundle b) { avisarJs("parcial", primero(b)); }
                @Override public void onEvent(int tipo, Bundle b) { }
            });
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        oido.startListening(i);
    }

    private static String primero(Bundle b) {
        ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() ? "" : l.get(0);
    }

    private void decir(String texto) {
        if (!vozLista) {
            avisarJs("habla-fin", "");
            return;
        }
        voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "j" + System.currentTimeMillis());
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permisos, int[] resultados) {
        boolean ok = resultados.length > 0 && resultados[0] == PackageManager.PERMISSION_GRANTED;
        if (codigo == PERMISO_PALABRA) {
            boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            if (mic && prefs.getBoolean("palabra", false) && Settings.canDrawOverlays(this) && !EscuchaService.corriendo()) EscuchaService.iniciar(this);
            return;
        }
        if (codigo == PERMISO_MIC) {
            if (ok && escucharTrasPermiso) empezarEscucha();
            else if (!ok) avisarJs("error", "permiso");
            escucharTrasPermiso = false;
        }
    }

    // ---------- Puente con la página (window.JarvisAndroid) ----------
    class Puente {
        @JavascriptInterface
        public void escuchar() {
            if (origenValido()) runOnUiThread(MainActivity.this::empezarEscucha);
        }

        @JavascriptInterface
        public void detener() {
            runOnUiThread(() -> { if (oido != null) oido.stopListening(); });
        }

        @JavascriptInterface
        public void hablar(String texto) {
            if (origenValido()) runOnUiThread(() -> decir(texto));
        }

        @JavascriptInterface
        public void callar() {
            runOnUiThread(() -> { if (voz != null) voz.stop(); });
        }

        @JavascriptInterface
        public String ejecutar(String json) {
            if (!origenValido()) return "No permitido.";
            return acciones.ejecutar(json);
        }

        @JavascriptInterface
        public String estado() {
            try {
                return new JSONObject()
                        .put("palabra", prefs.getBoolean("palabra", false) && EscuchaService.corriendo())
                        .put("accesibilidad", EnviadorWhatsApp.activo(MainActivity.this))
                        .put("superposicion", Settings.canDrawOverlays(MainActivity.this))
                        .put("error", EscuchaService.ultimoError)
                        .toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String palabraClave(boolean activar, String clave) {
            if (!origenValido()) return "No permitido.";
            return activarPalabra(activar, clave);
        }

        @JavascriptInterface
        public String abrirAccesibilidad() {
            if (!origenValido()) return "No permitido.";
            return abrirAjustesAccesibilidad();
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (oido != null) oido.destroy();
        if (voz != null) voz.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
