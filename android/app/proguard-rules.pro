# Preserve annotations, generic signatures, and enclosing metadata for Capacitor/Biometric reflection
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,SourceFile,LineNumberTable

# BütçePro native classes (Activity, Plugin, WidgetProvider, Bridges, Stores)
-keep class com.butcepro.app.** { *; }
-keep class com.butcepro.app.NotificationFeatureBridge { *; }
-keep class com.butcepro.app.ButceProNotificationListener { *; }
-dontwarn com.butcepro.app.ButceProNotificationListener

# Capacitor runtime and plugins
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# AndroidX BiometricPrompt and WebView JS interfaces
-keep class androidx.biometric.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
