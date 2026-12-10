package com.edinson.jarvis;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.provider.AlarmClock;
import android.provider.ContactsContract;

import org.json.JSONObject;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

/**
 * Acciones que Jarvis puede hacer en el celular. Solo las de esta lista (lista blanca):
 * alarma, temporizador, abrir_app, llamar, whatsapp, linterna, volumen.
 * Cada una devuelve un texto corto que la app muestra como confirmación.
 */
class Acciones {

    static final int PERMISO_OTROS = 2;
    private final Activity a;
    private String aviso = null; // mensaje cuando falta un permiso o no se encuentra algo

    Acciones(Activity actividad) {
        this.a = actividad;
    }

    String ejecutar(String json) {
        try {
            JSONObject o = new JSONObject(json);
            switch (o.optString("tipo")) {
                case "alarma": return alarma(o);
                case "temporizador": return temporizador(o);
                case "abrir_app": return abrirApp(o.optString("app"));
                case "llamar": return llamar(o.optString("contacto"));
                case "whatsapp": return whatsapp(o.optString("contacto"), o.optString("mensaje"), o.optBoolean("enviar", false));
                case "linterna": return linterna(o.optBoolean("encender", true));
                case "volumen": return o.has("cambio") ? cambiarVolumen("subir".equals(o.optString("cambio"))) : volumen(o.optInt("nivel", 50));
                default: return "Todavía no sé hacer eso.";
            }
        } catch (Exception e) {
            return "No pude hacerlo: " + e.getMessage();
        }
    }

    private String alarma(JSONObject o) {
        int h = o.optInt("hora", -1), m = o.optInt("minuto", 0);
        if (h < 0 || h > 23 || m < 0 || m > 59) return "Hora no válida.";
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, h)
                .putExtra(AlarmClock.EXTRA_MINUTES, m)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        String etiqueta = o.optString("etiqueta");
        if (!etiqueta.isEmpty()) i.putExtra(AlarmClock.EXTRA_MESSAGE, etiqueta);
        a.startActivity(i);
        return String.format(Locale.US, "⏰ Alarma creada: %02d:%02d%s", h, m, etiqueta.isEmpty() ? "" : " · " + etiqueta);
    }

    private String temporizador(JSONObject o) {
        int s = o.optInt("segundos", 0);
        if (s < 1 || s > 86400) return "Duración no válida.";
        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, s)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        String etiqueta = o.optString("etiqueta");
        if (!etiqueta.isEmpty()) i.putExtra(AlarmClock.EXTRA_MESSAGE, etiqueta);
        a.startActivity(i);
        String duracion = s >= 3600 ? (s / 3600) + " h " + (s % 3600 / 60) + " min" : s >= 60 ? (s / 60) + " min" : s + " s";
        return "⏱️ Temporizador de " + duracion + (etiqueta.isEmpty() ? "" : " · " + etiqueta);
    }

    private String abrirApp(String nombre) {
        String buscado = normalizar(nombre);
        if (buscado.isEmpty()) return "¿Qué app abro?";
        PackageManager pm = a.getPackageManager();
        Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> apps = pm.queryIntentActivities(q, 0);
        ResolveInfo mejor = null;
        int puntos = 0;
        for (ResolveInfo r : apps) {
            String etiqueta = normalizar(String.valueOf(r.loadLabel(pm)));
            int p = etiqueta.equals(buscado) ? 3 : etiqueta.startsWith(buscado) ? 2 : etiqueta.contains(buscado) ? 1 : 0;
            if (p > puntos) { puntos = p; mejor = r; }
        }
        if (mejor == null) return "No encontré la app \"" + nombre + "\".";
        Intent abrir = pm.getLaunchIntentForPackage(mejor.activityInfo.packageName);
        if (abrir == null) return "No pude abrir " + nombre + ".";
        a.startActivity(abrir);
        return "📱 Abriendo " + mejor.loadLabel(pm);
    }

    private String llamar(String contacto) {
        String numero = numeroDe(contacto);
        if (numero == null) return aviso;
        if (a.checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) {
            a.startActivity(new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + numero)));
            return "📞 Llamando a " + contacto;
        }
        pedir(Manifest.permission.CALL_PHONE); // la próxima vez llamará directo
        a.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + numero)));
        return "📞 Número listo: toca llamar (acepta el permiso para que la próxima vez llame directo).";
    }

    /** enviar=true: el usuario ya confirmó por voz; si la Accesibilidad está activa, se envía solo. */
    private String whatsapp(String contacto, String mensaje, boolean enviar) {
        String numero = numeroDe(contacto);
        if (numero != null) {
            String digitos = numero.replaceAll("[^0-9]", "");
            if (digitos.length() == 10 && digitos.startsWith("3")) digitos = "57" + digitos; // celular de Colombia
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=" + digitos + "&text=" + Uri.encode(mensaje)));
            String paquete = instalado("com.whatsapp") ? "com.whatsapp" : instalado("com.whatsapp.w4b") ? "com.whatsapp.w4b" : null;
            if (paquete != null) i.setPackage(paquete);
            boolean automatico = enviar && paquete != null && EnviadorWhatsApp.activo(a);
            if (automatico) EnviadorWhatsApp.esperarEnvio(contacto);
            a.startActivity(i);
            if (automatico) return "💬 Enviando a " + contacto + "…";
            if (enviar) return "💬 Mensaje listo para " + contacto + ": toca enviar. (Para que lo envíe yo solo, activa «WhatsApp automático» en el menú ⋯)";
            return "💬 Mensaje listo para " + contacto + ": toca enviar.";
        }
        if (a.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return aviso;
        if (enviar) return "💬 No encontré a " + contacto + " en tus contactos. Dime el nombre como está guardado.";
        // Sin número: abrir WhatsApp con el texto y que el usuario elija el chat
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, mensaje).setPackage("com.whatsapp");
        a.startActivity(i);
        return "💬 No encontré a " + contacto + " en tus contactos: elige el chat.";
    }

    private String linterna(boolean encender) throws Exception {
        CameraManager cm = a.getSystemService(CameraManager.class);
        for (String id : cm.getCameraIdList()) {
            Boolean flash = cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            if (Boolean.TRUE.equals(flash)) {
                cm.setTorchMode(id, encender);
                return encender ? "🔦 Linterna encendida" : "🔦 Linterna apagada";
            }
        }
        return "Este celular no tiene linterna.";
    }

    private String volumen(int nivel) {
        nivel = Math.max(0, Math.min(100, nivel));
        AudioManager am = a.getSystemService(AudioManager.class);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * nivel / 100f), AudioManager.FLAG_SHOW_UI);
        return "🔊 Volumen al " + nivel + "%";
    }

    private String cambiarVolumen(boolean subir) {
        AudioManager am = a.getSystemService(AudioManager.class);
        for (int i = 0; i < 2; i++) // dos pasos para que se note
            am.adjustStreamVolume(AudioManager.STREAM_MUSIC, subir ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, i == 1 ? AudioManager.FLAG_SHOW_UI : 0);
        int nivel = Math.round(100f * am.getStreamVolume(AudioManager.STREAM_MUSIC) / am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        return "🔊 Volumen al " + nivel + "%";
    }

    // ---------- Ayudas ----------

    private boolean instalado(String paquete) {
        try {
            a.getPackageManager().getPackageInfo(paquete, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** Número de teléfono a partir de un número escrito o del nombre de un contacto. null si no se pudo (ver aviso). */
    private String numeroDe(String contacto) {
        aviso = null;
        String digitos = contacto.replaceAll("[^0-9+]", "");
        if (digitos.replace("+", "").length() >= 7) return digitos;
        if (a.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            pedir(Manifest.permission.READ_CONTACTS);
            aviso = "Necesito permiso para ver tus contactos. Acéptalo y repíteme la orden.";
            return null;
        }
        String[] cols = {ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER};
        String buscado = normalizar(contacto);
        String mejor = null;
        int puntos = 0;
        try (Cursor c = a.getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, cols, null, null, null)) {
            while (c != null && c.moveToNext()) {
                String nombre = normalizar(c.getString(0));
                int p = nombre.equals(buscado) ? 3 : nombre.startsWith(buscado) ? 2 : nombre.contains(buscado) ? 1 : 0;
                if (p > puntos) { puntos = p; mejor = c.getString(1); }
            }
        }
        if (mejor == null) aviso = "No encontré a \"" + contacto + "\" en tus contactos.";
        return mejor;
    }

    private void pedir(String permiso) {
        a.runOnUiThread(() -> a.requestPermissions(new String[]{permiso}, PERMISO_OTROS));
    }

    static String normalizar(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "").trim();
    }
}
