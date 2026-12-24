package com.fourgcar.app.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.random.Random

object CarImageProcessor {

    const val OUTPUT_WIDTH = 1000
    const val OUTPUT_HEIGHT = 542

    private const val CAR_ALPHA_THRESHOLD = 64
    private const val CAR_TRANSPARENT_THRESHOLD = 16
    private const val CAR_MIN_TRANSPARENT_RATIO = 0.015f
    private const val CAR_MAX_SOURCE_EDGE = 2048
    private const val CAR_MARGIN_X = 16
    private const val CAR_MARGIN_BOTTOM = 16
    private const val CAR_MARGIN_TOP = 8

    class ProcessedCar(
        val filePath: String,
        val width: Int,
        val height: Int
    )

    private data class AlphaBounds(
        val x0: Int,
        val y0: Int,
        val x1: Int,
        val y1: Int,
        val transparentRatio: Float
    )

    fun process(context: Context, uri: Uri, carsDir: File): ProcessedCar {
        val resolver = context.contentResolver
        val boundsOptions = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        try {
            val stream = resolver.openInputStream(uri) ?: throw IllegalArgumentException("图片读取失败")
            stream.use { BitmapFactory.decodeStream(it, null, boundsOptions) }
        } catch (e: IllegalArgumentException) {
            throw e
        } catch (e: Exception) {
            throw IllegalArgumentException("图片读取失败")
        }

        val originalWidth = boundsOptions.outWidth
        val originalHeight = boundsOptions.outHeight
        if (originalWidth <= 0 || originalHeight <= 0) {
            throw IllegalArgumentException("无法读取图片尺寸")
        }

        var sampleSize = 1
        while (max(originalWidth, originalHeight) / sampleSize > CAR_MAX_SOURCE_EDGE) {
            sampleSize *= 2
        }
        val decodeOptions = BitmapFactory.Options().apply {
            inPreferredConfig = Bitmap.Config.ARGB_8888
            inSampleSize = sampleSize
        }

        val decoded = try {
            val stream = resolver.openInputStream(uri) ?: throw IllegalArgumentException("图片读取失败")
            stream.use { BitmapFactory.decodeStream(it, null, decodeOptions) }
        } catch (e: IllegalArgumentException) {
            throw e
        } catch (e: OutOfMemoryError) {
            throw IllegalArgumentException("图片过大，请更换图片")
        } catch (e: Exception) {
            null
        }
        val source = decoded ?: throw IllegalArgumentException("图片读取失败")

        var scanBitmap: Bitmap? = null
        var outputBitmap: Bitmap? = null
        try {
            val sourceWidth = source.width
            val sourceHeight = source.height
            if (sourceWidth <= 0 || sourceHeight <= 0) {
                throw IllegalArgumentException("无法读取图片尺寸")
            }

            val scanScale = min(480f / sourceWidth, 360f / sourceHeight)
            val scanWidth = max(1, (sourceWidth * scanScale).roundToInt())
            val scanHeight = max(1, (sourceHeight * scanScale).roundToInt())
            scanBitmap = Bitmap.createScaledBitmap(source, scanWidth, scanHeight, true)
            val scan = scanCarAlpha(scanBitmap, scanWidth, scanHeight)
                ?: throw IllegalArgumentException("未识别到车模主体")
            if (scan.transparentRatio < CAR_MIN_TRANSPARENT_RATIO) {
                throw IllegalArgumentException("请上传透明背景车模（PNG）")
            }
            val subjectWidth = scan.x1 - scan.x0 + 1
            val subjectHeight = scan.y1 - scan.y0 + 1
            if (subjectWidth < scanWidth * 0.2f || subjectHeight < scanHeight * 0.15f) {
                throw IllegalArgumentException("车模主体过小，请重新生成")
            }

            val sx = max(0, floor(scan.x0.toFloat() / scanWidth * sourceWidth).toInt())
            val sy = max(0, floor(scan.y0.toFloat() / scanHeight * sourceHeight).toInt())
            val ex = min(sourceWidth, ceil((scan.x1 + 1).toFloat() / scanWidth * sourceWidth).toInt())
            val ey = min(sourceHeight, ceil((scan.y1 + 1).toFloat() / scanHeight * sourceHeight).toInt())
            val cropWidth = ex - sx
            val cropHeight = ey - sy
            if (cropWidth < 2 || cropHeight < 2) {
                throw IllegalArgumentException("未识别到车模主体")
            }

            val result = Bitmap.createBitmap(
                OUTPUT_WIDTH,
                OUTPUT_HEIGHT,
                Bitmap.Config.ARGB_8888
            )
            outputBitmap = result
            val canvas = Canvas(result)
            val maxWidth = OUTPUT_WIDTH - CAR_MARGIN_X * 2
            val maxHeight = OUTPUT_HEIGHT - CAR_MARGIN_TOP - CAR_MARGIN_BOTTOM
            val outputScale = min(
                maxWidth.toFloat() / cropWidth,
                maxHeight.toFloat() / cropHeight
            )
            val destWidth = max(1, (cropWidth * outputScale).roundToInt())
            val destHeight = max(1, (cropHeight * outputScale).roundToInt())
            val destX = (OUTPUT_WIDTH - destWidth) / 2
            val destY = OUTPUT_HEIGHT - CAR_MARGIN_BOTTOM - destHeight
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            canvas.drawBitmap(
                source,
                Rect(sx, sy, ex, ey),
                Rect(destX, destY, destX + destWidth, destY + destHeight),
                paint
            )

            if (!carsDir.exists() && !carsDir.mkdirs()) {
                throw IllegalStateException("无法创建车模目录")
            }
            val file = File(
                carsDir,
                "car_${System.currentTimeMillis()}_${Random.nextInt(1000, 10000)}.png"
            )
            var saved = false
            try {
                FileOutputStream(file).use { output ->
                    if (!result.compress(Bitmap.CompressFormat.PNG, 100, output)) {
                        throw IllegalStateException("保存车模失败")
                    }
                }
                saved = true
            } finally {
                if (!saved) {
                    file.delete()
                }
            }
            return ProcessedCar(file.absolutePath, OUTPUT_WIDTH, OUTPUT_HEIGHT)
        } finally {
            if (scanBitmap != null && scanBitmap !== source) {
                scanBitmap.recycle()
            }
            outputBitmap?.recycle()
            if (!source.isRecycled) {
                source.recycle()
            }
        }
    }

    private fun scanCarAlpha(bitmap: Bitmap, width: Int, height: Int): AlphaBounds? {
        val pixels = IntArray(width * height)
        bitmap.getPixels(pixels, 0, width, 0, 0, width, height)
        var x0 = width
        var y0 = height
        var x1 = -1
        var y1 = -1
        var transparent = 0
        var index = 0
        for (y in 0 until height) {
            for (x in 0 until width) {
                val alpha = (pixels[index] ushr 24) and 0xFF
                if (alpha < CAR_TRANSPARENT_THRESHOLD) {
                    transparent++
                }
                if (alpha > CAR_ALPHA_THRESHOLD) {
                    if (x < x0) x0 = x
                    if (x > x1) x1 = x
                    if (y < y0) y0 = y
                    if (y > y1) y1 = y
                }
                index++
            }
        }
        if (x1 < 0) {
            return null
        }
        return AlphaBounds(
            x0 = x0,
            y0 = y0,
            x1 = x1,
            y1 = y1,
            transparentRatio = transparent.toFloat() / (width * height)
        )
    }
}
