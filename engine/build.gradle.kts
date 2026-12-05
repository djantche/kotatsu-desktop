plugins {
    application
    kotlin("jvm") version "2.2.10"
}

val parsersVersion: String by project

kotlin {
    jvmToolchain(17)
}

dependencies {
    implementation("com.github.Kotatsu-Redo:kotatsu-parsers-redo:$parsersVersion")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.10.2")
    implementation("com.squareup.okhttp3:okhttp:5.1.0")
    implementation("com.squareup.okhttp3:okhttp-dnsoverhttps:5.1.0")
    implementation("com.squareup.okio:okio:3.16.0")
    implementation("org.json:json:20240303")
    implementation("org.jsoup:jsoup:1.21.2")
    implementation("androidx.collection:collection:1.5.0")
    // Java ne lit pas le WebP, nécessaire pour reconstituer les images brouillées de certaines sources
    runtimeOnly("com.twelvemonkeys.imageio:imageio-webp:3.15.3")
}

application {
    mainClass.set("desktop.MainKt")
}
