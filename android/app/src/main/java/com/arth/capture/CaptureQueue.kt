package com.arth.capture

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.io.FileOutputStream
import java.security.KeyStore
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/** A queued notification, decrypted. Lives in memory only. */
internal data class QueuedItem(
  val id: String,
  val packageName: String,
  val title: String,
  val text: String,
  val postedAt: String,
)

/**
 * Encrypted on-device queue between the notification listener and the app
 * (ADR 0006 §2, decision O12).
 *
 * - One file per notification in `noBackupFilesDir`, which Android never backs
 *   up or transfers. Each is AES-256-GCM encrypted with a non-exportable
 *   Android Keystore key.
 * - The key has no user-authentication requirement because notifications
 *   arrive while the phone is locked.
 * - Bounded: at most [MAX_ITEMS] files, each dropped after [TTL_MS].
 * - Nothing here logs; errors drop the item silently.
 */
internal object CaptureQueue {
  private const val KEY_ALIAS = "in.arthapp.app.capture-queue"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val GCM_TAG_BITS = 128
  private const val MAX_ITEMS = 200
  private const val TTL_MS = 7L * 24 * 60 * 60 * 1000

  /** Ids are file names we generated; anything else from JS is ignored (no path traversal). */
  private val ID_PATTERN = Regex("^\\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

  private fun dir(context: Context): File =
    File(context.noBackupFilesDir, "capture-queue").apply { mkdirs() }

  private fun key(): SecretKey {
    val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let {
      return it
    }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(
      KeyGenParameterSpec.Builder(
          KEY_ALIAS,
          KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
    )
    return generator.generateKey()
  }

  private fun isoUtc(millis: Long): String =
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
      .apply { timeZone = TimeZone.getTimeZone("UTC") }
      .format(Date(millis))

  @Synchronized
  fun enqueue(context: Context, packageName: String, title: String, text: String, postTime: Long) {
    val json =
      JSONObject()
        .put("packageName", packageName)
        .put("title", title)
        .put("text", text)
        .put("postedAt", isoUtc(postTime))
    // Zero-padded post time first, so name order is time order.
    val name = String.format(Locale.US, "%013d-%s", postTime, UUID.randomUUID())
    val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key()) }
    // The name (which drives the time limit and eviction) is authenticated
    // with the contents, so renaming a file makes it undecryptable.
    cipher.updateAAD(name.toByteArray(Charsets.UTF_8))
    val sealed = cipher.doFinal(json.toString().toByteArray(Charsets.UTF_8))
    val iv = cipher.iv

    val folder = dir(context)
    val tmp = File(folder, "$name.tmp")
    FileOutputStream(tmp).use { out ->
      out.write(byteArrayOf(iv.size.toByte()) + iv + sealed)
      out.fd.sync() // on disk before the rename, so a power cut can't leave a torn file
    }
    if (!tmp.renameTo(File(folder, name))) { // atomic: a reader never sees half a file
      tmp.delete()
      return
    }

    folder.listFiles { f -> ID_PATTERN.matches(f.name) }
      ?.sortedBy { it.name }
      ?.dropLast(MAX_ITEMS)
      ?.forEach { it.delete() }
  }

  @Synchronized
  fun read(context: Context, now: Long = System.currentTimeMillis()): List<QueuedItem> {
    val files = dir(context).listFiles()?.sortedBy { it.name } ?: return emptyList()
    val key = key()
    val items = mutableListOf<QueuedItem>()
    for (file in files) {
      if (!ID_PATTERN.matches(file.name)) {
        file.delete() // stray .tmp from an interrupted write, or unknown
        continue
      }
      val postTime = file.name.substring(0, 13).toLong()
      if (now - postTime > TTL_MS) {
        file.delete()
        continue
      }
      try {
        val bytes = file.readBytes()
        val ivLength = bytes[0].toInt()
        val cipher =
          Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, bytes, 1, ivLength))
            updateAAD(file.name.toByteArray(Charsets.UTF_8))
          }
        val json =
          JSONObject(String(cipher.doFinal(bytes, 1 + ivLength, bytes.size - 1 - ivLength), Charsets.UTF_8))
        items +=
          QueuedItem(
            id = file.name,
            packageName = json.getString("packageName"),
            title = json.getString("title"),
            text = json.getString("text"),
            postedAt = json.getString("postedAt"),
          )
      } catch (_: Exception) {
        file.delete() // tampered, truncated or from a lost key: never readable
      }
    }
    return items
  }

  @Synchronized
  fun delete(context: Context, ids: List<String>) {
    val folder = dir(context)
    ids.filter { ID_PATTERN.matches(it) }.forEach { File(folder, it).delete() }
  }
}
