package com.fourgcar.app.api

import com.fourgcar.app.util.TokenStore
import com.fourgcar.app.util.VendorConfig
import com.google.gson.Gson
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

object ApiClient {
    @JvmStatic
    fun create(tokenStore: TokenStore): RelayApiService {
        val client = OkHttpClient.Builder()
            .addInterceptor(BearerInterceptor(tokenStore))
            .build()

        return Retrofit.Builder()
            .baseUrl(VendorConfig.BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create(Gson()))
            .build()
            .create(RelayApiService::class.java)
    }
}
