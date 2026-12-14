package com.fourgcar.app.api

import com.fourgcar.app.util.TokenStore
import okhttp3.Interceptor
import okhttp3.Response

class BearerInterceptor(private val tokenStore: TokenStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (request.url.encodedPath.endsWith("/oauth/token")) {
            return chain.proceed(request)
        }

        val accessToken = tokenStore.loadToken()?.access_token
        if (accessToken.isNullOrEmpty()) {
            return chain.proceed(request)
        }

        val newRequest = request.newBuilder()
            .header("Authorization", "Bearer $accessToken")
            .build()
        return chain.proceed(newRequest)
    }
}
