package br.ermita.acionamento

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.util.Base64
import android.view.Window
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import org.json.JSONArray
import java.io.File

/** Foto da câmera esperando a página (o processo sobrevive à Activity; ver MainActivity e [ErmitaBridge.fotoPendente]). */
object FotoPendente {
    @Volatile var uri: Uri? = null
}

/** content:// do FileProvider (autoridade do AndroidManifest, pastas em res/xml/file_paths.xml) para outro app ler. */
fun Activity.shareableUri(file: File): Uri = FileProvider.getUriForFile(this, "$packageName.files", file)

/**
 * Ponte com o JavaScript (src/platform.ts, `window.ErmitaAndroid`). Na WebView não há navigator.share nem nova aba:
 * o app manda o link do WhatsApp ou as fotos (base64) e o Android abre o WhatsApp.
 * Os métodos que devolvem String devolvem "" em caso de sucesso ou a mensagem de erro para o app mostrar.
 */
class ErmitaBridge(private val activity: Activity, private val updater: Updater) {

    /** Abre a conversa do WhatsApp com o texto (link https://wa.me/...; o Android entrega ao WhatsApp instalado). */
    @JavascriptInterface
    fun abrirWhatsApp(url: String): String {
        if (!RegrasEnvio.urlWhatsAppValida(url)) return "Link do WhatsApp inválido."
        return tenta("abrir o WhatsApp") { start(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    }

    /**
     * Envia as fotos (array JSON de base64 de JPEG) com o texto: direto para o WhatsApp, se só um estiver instalado,
     * ou pela lista de apps do Android. O WhatsApp abre na escolha do contato ou grupo.
     */
    @JavascriptInterface
    fun enviarFotos(texto: String, fotosJson: String): String = tenta("enviar as fotos") {
        val fotos = runCatching { JSONArray(fotosJson) }.getOrNull() ?: error("lista de fotos inválida")
        RegrasEnvio.recusaQuantidade(fotos.length())?.let { error(it) }
        val dir = File(activity.cacheDir, "envio").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() } // só as fotos do envio atual ficam no aparelho
        val uris = ArrayList<Uri>()
        for (i in 0 until fotos.length()) {
            val bytes = runCatching { Base64.decode(fotos.getString(i), Base64.DEFAULT) }.getOrNull()
            if (bytes == null || bytes.isEmpty()) error("a foto ${i + 1} está corrompida")
            val file = File(dir, RegrasEnvio.nomeFoto(i)).apply { writeBytes(bytes) }
            uris.add(activity.shareableUri(file))
        }
        val send = Intent(Intent.ACTION_SEND_MULTIPLE)
            .setType("image/jpeg")
            .putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
            .putExtra(Intent.EXTRA_TEXT, texto)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        // A permissão de leitura vale para as uris do ClipData (o EXTRA_STREAM sozinho não leva a permissão).
        send.clipData = ClipData.newRawUri(null, uris[0]).apply { for (u in uris.drop(1)) addItem(ClipData.Item(u)) }
        val pacote = RegrasEnvio.pacoteWhatsApp(instalados())
        start(if (pacote != null) send.setPackage(pacote) else Intent.createChooser(send, "Enviar pelo WhatsApp"))
    }

    /**
     * Foto da câmera que chegou com o app reaberto pelo Android (MainActivity): JPEG em base64, ou "" se não houver.
     * Entregue uma vez só (a página guarda no IndexedDB).
     */
    @JavascriptInterface
    fun fotoPendente(): String {
        val uri = FotoPendente.uri ?: return ""
        FotoPendente.uri = null
        val bytes = runCatching { activity.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() ?: return ""
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    /** Barras de status e de navegação com a cor e o modo do tema escolhido no app (dono do tema: src/theme.ts). */
    @JavascriptInterface
    fun setSystemBars(color: String, dark: Boolean) {
        val c = runCatching { Color.parseColor(color) }.getOrNull() ?: return
        activity.runOnUiThread {
            val window = activity.window
            window.decorView.setBackgroundColor(c) // Android 15: as barras ficam por cima do fundo da janela
            @Suppress("DEPRECATION")
            window.statusBarColor = c
            @Suppress("DEPRECATION")
            window.navigationBarColor = c
            pintarIconesDasBarras(window, dark)
        }
    }

    /** Baixa e instala a versão nova do APK (src/update.ts); o andamento volta pelo evento "ermita-update". */
    @JavascriptInterface
    fun installUpdate(url: String, size: Double): String = updater.start(url, size.toLong())

    /** Quais WhatsApps (comum e Business) estão instalados (Android 11+: declarados em <queries> no manifest). */
    private fun instalados(): Set<String> =
        RegrasEnvio.PACOTES.filter { pacote ->
            runCatching { activity.packageManager.getPackageInfo(pacote, 0) }.isSuccess
        }.toSet()

    private fun start(intent: Intent) {
        // Métodos @JavascriptInterface rodam fora da thread principal; a verificação de app disponível é feita aqui.
        if (intent.action != Intent.ACTION_CHOOSER && intent.resolveActivity(activity.packageManager) == null) {
            throw ActivityNotFoundException()
        }
        activity.runOnUiThread { runCatching { activity.startActivity(intent) } }
    }

    private inline fun tenta(acao: String, block: () -> Unit): String =
        try {
            block()
            ""
        } catch (e: ActivityNotFoundException) {
            "Não foi possível $acao: o WhatsApp não está instalado."
        } catch (e: Exception) {
            "Não foi possível $acao: ${e.message ?: e.javaClass.simpleName}."
        }
}

/** Ícones das barras de status e de navegação: claros sobre fundo escuro, escuros sobre fundo claro. */
internal fun pintarIconesDasBarras(window: Window, escuro: Boolean) {
    WindowCompat.getInsetsController(window, window.decorView).apply {
        isAppearanceLightStatusBars = !escuro
        isAppearanceLightNavigationBars = !escuro
    }
}
