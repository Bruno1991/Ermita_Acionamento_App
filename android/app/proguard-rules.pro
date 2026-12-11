# Métodos chamados pelo JavaScript (window.ErmitaAndroid): o R8 não pode renomear nem remover.
-keepclassmembers class br.ermita.acionamento.ErmitaBridge {
    @android.webkit.JavascriptInterface <methods>;
}
