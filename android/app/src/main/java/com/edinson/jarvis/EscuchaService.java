package com.edinson.jarvis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import ai.picovoice.porcupine.Porcupine;
import ai.picovoice.porcupine.PorcupineManager;

/**
 * Escucha la palabra "Jarvis" con la app cerrada (Picovoice Porcupine: funciona dentro del celular,
 * sin enviar audio a ningún lado). Al oírla abre Jarvis ya escuchando.
 * Se pausa mientras Jarvis está en pantalla (ahí el micrófono lo usa el reconocimiento de voz).
 */
public class EscuchaService extends Service {

    static final String CANAL = "escucha";
    static final String PREFS = "jarvis";
    static volatile String ultimoError = "";

    private static EscuchaService yo;
    private static boolean pausaPedida = false;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private PorcupineManager detector;
    private boolean escuchando = false;

    static void iniciar(Context c) {
        c.startForegroundService(new Intent(c, EscuchaService.class));
    }

    static void parar(Context c) {
        c.stopService(new Intent(c, EscuchaService.class));
    }

    static boolean corriendo() {
        return yo != null;
    }

    /** Jarvis en pantalla: soltar el micrófono. */
    static void pausar() {
        pausaPedida = true;
        if (yo != null) yo.aplicarPausa();
    }

    /** Jarvis en segundo plano: volver a escuchar "Jarvis". */
    static void reanudar() {
        pausaPedida = false;
        if (yo != null) yo.aplicarPausa();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        yo = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            crearCanal();
            Notification n = notificacion("Di «Jarvis» para hablar conmigo");
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            else startForeground(1, n);
        } catch (Exception e) {
            fallar("Android no dejó activar la escucha: " + e.getMessage());
            return START_NOT_STICKY;
        }
        if (detector == null) crearDetector();
        return START_NOT_STICKY; // se vuelve a activar al abrir Jarvis
    }

    private void crearDetector() {
        String clave = getSharedPreferences(PREFS, MODE_PRIVATE).getString("picovoice", "");
        try {
            detector = new PorcupineManager.Builder()
                    .setAccessKey(clave)
                    .setKeyword(Porcupine.BuiltInKeyword.JARVIS)
                    .setSensitivity(0.6f)
                    .build(getApplicationContext(), indice -> principal.post(this::detectado));
            ultimoError = "";
            aplicarPausa();
        } catch (Exception e) {
            fallar("La clave de Picovoice no funcionó: " + e.getMessage());
        }
    }

    private void detectado() {
        pausaPedida = true;
        aplicarPausa();
        try {
            startActivity(new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .putExtra("escuchar", true));
        } catch (Exception e) {
            pausaPedida = false;
            aplicarPausa();
        }
    }

    private void aplicarPausa() {
        if (detector == null) return;
        try {
            if (pausaPedida && escuchando) {
                detector.stop();
                escuchando = false;
            } else if (!pausaPedida && !escuchando) {
                detector.start();
                escuchando = true;
            }
        } catch (Exception e) {
            ultimoError = "Micrófono ocupado: " + e.getMessage();
        }
    }

    private void fallar(String motivo) {
        ultimoError = motivo;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("palabra", false).apply();
        stopSelf();
    }

    private void crearCanal() {
        NotificationChannel canal = new NotificationChannel(CANAL, "Escucha de «Jarvis»", NotificationManager.IMPORTANCE_LOW);
        canal.setDescription("Aviso fijo mientras Jarvis espera que digas su nombre");
        getSystemService(NotificationManager.class).createNotificationChannel(canal);
    }

    private Notification notificacion(String texto) {
        PendingIntent abrir = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CANAL)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("Jarvis te escucha")
                .setContentText(texto)
                .setContentIntent(abrir)
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        if (detector != null) {
            try {
                if (escuchando) detector.stop();
            } catch (Exception ignorado) {
            }
            try { detector.delete(); } catch (Exception ignorado) { }
            detector = null;
        }
        escuchando = false;
        yo = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
