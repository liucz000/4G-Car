package com.fourgcar.app.util

import android.content.Context
import android.content.SharedPreferences
import com.fourgcar.app.model.CarModel
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.io.File

class CarModelStore(context: Context) {

    private val appContext = context.applicationContext
    private val preferences: SharedPreferences =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val gson = Gson()
    private val carsDir = File(appContext.filesDir, CARS_DIR_NAME)

    fun getCarsDir(): File {
        if (!carsDir.exists()) {
            carsDir.mkdirs()
        }
        return carsDir
    }

    fun loadCars(): MutableList<CarModel> {
        val saved = preferences.getString(KEY_CUSTOM_CARS, null)
        val parsed: List<CarModel?>? = if (saved.isNullOrBlank()) {
            null
        } else {
            try {
                gson.fromJson<List<CarModel?>>(
                    saved,
                    object : TypeToken<List<CarModel?>>() {}.type
                )
            } catch (ignored: Exception) {
                null
            }
        }
        val original = parsed.orEmpty()
        val valid = original
            .filterNotNull()
            .filter { car ->
                !car.id.isNullOrBlank() &&
                    !car.filePath.isNullOrBlank() &&
                    File(car.filePath).isFile
            }
            .take(MAX_CARS)
            .toMutableList()
        if (valid.size != original.size) {
            saveCars(valid)
        }
        return valid
    }

    fun saveCars(cars: List<CarModel>) {
        preferences.edit().putString(KEY_CUSTOM_CARS, gson.toJson(cars)).apply()
    }

    fun loadActiveCarId(): String {
        return preferences.getString(KEY_ACTIVE_CAR, "").orEmpty()
    }

    fun saveActiveCarId(carId: String?) {
        preferences.edit().putString(KEY_ACTIVE_CAR, carId?.trim().orEmpty()).apply()
    }

    fun deleteFile(filePath: String?) {
        if (filePath.isNullOrBlank()) {
            return
        }
        try {
            val base = getCarsDir().canonicalFile
            val target = File(filePath).canonicalFile
            if (target.path.startsWith(base.path + File.separator)) {
                target.delete()
            }
        } catch (ignored: Exception) {
        }
    }

    fun nextName(cars: List<CarModel>): String {
        val names = cars.map { it.name }.toSet()
        var index = 1
        while (names.contains("我的车模 $index")) {
            index++
        }
        return "我的车模 $index"
    }

    companion object {
        const val MAX_CARS = 6
        private const val PREFS_NAME = "car_garage"
        private const val CARS_DIR_NAME = "cars"
        private const val KEY_CUSTOM_CARS = "custom_cars"
        private const val KEY_ACTIVE_CAR = "active_car"
    }
}
