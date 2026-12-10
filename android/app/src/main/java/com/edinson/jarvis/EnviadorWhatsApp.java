package com.edinson.jarvis;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.List;

/**
 * Pulsa "Enviar" en WhatsApp por el usuario, pero SOLO justo después de que él confirme por voz
 * un mensaje en Jarvis (ventana de 20 segundos para un único envío). El resto del tiempo no hace nada.
 * Se activa en Ajustes → Accesibilidad → Jarvis.
 */
public class EnviadorWhatsApp extends AccessibilityService {

    private static volatile long hasta = 0;
    private static volatile String contacto = "";

    /** Lo llama Acciones justo antes de abrir el chat con el mensaje ya escrito. */
    static void esperarEnvio(String nombre) {
        contacto = nombre;
        hasta = SystemClock.elapsedRealtime() + 20_000;
    }

    /** ¿Está activado este servicio en Accesibilidad? */
    static boolean activo(Context c) {
        String lista = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (lista == null) return false;
        ComponentName yo = new ComponentName(c, EnviadorWhatsApp.class);
        for (String parte : lista.split(":")) {
            if (yo.equals(ComponentName.unflattenFromString(parte))) return true;
        }
        return false;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent evento) {
        if (SystemClock.elapsedRealtime() > hasta) return; // nadie ha pedido enviar nada
        AccessibilityNodeInfo raiz = getRootInActiveWindow();
        if (raiz == null) return;
        AccessibilityNodeInfo boton = buscarBotonEnviar(raiz);
        while (boton != null && !boton.isClickable()) boton = boton.getParent();
        if (boton == null) return;
        hasta = 0; // un único envío por confirmación
        if (boton.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
            String nombre = contacto;
            new Handler(Looper.getMainLooper()).postDelayed(() -> volverAJarvis(nombre), 900);
        }
    }

    private static AccessibilityNodeInfo buscarBotonEnviar(AccessibilityNodeInfo raiz) {
        for (String paquete : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
            List<AccessibilityNodeInfo> l = raiz.findAccessibilityNodeInfosByViewId(paquete + ":id/send");
            if (l != null && !l.isEmpty()) return l.get(0);
        }
        // Respaldo por si WhatsApp cambia el identificador: botón cuya descripción es "Enviar"/"Send"
        for (String texto : new String[]{"Enviar", "Send"}) {
            List<AccessibilityNodeInfo> l = raiz.findAccessibilityNodeInfosByText(texto);
            if (l == null) continue;
            for (AccessibilityNodeInfo n : l) {
                CharSequence d = n.getContentDescription();
                if (d != null && d.toString().equalsIgnoreCase(texto)) return n;
            }
        }
        return null;
    }

    private void volverAJarvis(String nombre) {
        try {
            startActivity(new Intent(this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .putExtra("enviado", nombre));
        } catch (Exception ignorado) {
        }
    }

    @Override
    public void onInterrupt() {
    }
}
