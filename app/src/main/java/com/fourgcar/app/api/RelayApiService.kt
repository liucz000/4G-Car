package com.fourgcar.app.api

import com.fourgcar.app.model.ApiEnvelope
import com.fourgcar.app.model.ArticleContent
import com.fourgcar.app.model.ArticleQuery
import com.fourgcar.app.model.ConfScnPayload
import com.fourgcar.app.model.ConfScnQuery
import com.fourgcar.app.model.DeviceInfo
import com.fourgcar.app.model.DeviceListByAppQuery
import com.fourgcar.app.model.DeviceListPayload
import com.fourgcar.app.model.DeviceQuery
import com.fourgcar.app.model.LoginPayload
import com.fourgcar.app.model.SaveDeviceConfigRequest
import com.fourgcar.app.model.SaveScnConfRequest
import com.fourgcar.app.model.SceneHandleRequest
import retrofit2.Call
import retrofit2.http.Body
import retrofit2.http.Field
import retrofit2.http.FormUrlEncoded
import retrofit2.http.POST

interface RelayApiService {
    @FormUrlEncoded
    @POST("oauth/token")
    fun login(
        @Field("username") username: String,
        @Field("password") password: String,
        @Field("client_id") clientId: String,
        @Field("client_secret") clientSecret: String,
        @Field("grant_type") grantType: String,
        @Field("shopId") shopId: String
    ): Call<ApiEnvelope<LoginPayload>>

    @POST("device/listByApp")
    fun listDevicesByApp(@Body body: DeviceListByAppQuery): Call<ApiEnvelope<List<DeviceInfo>>>

    @POST("device/getDevsConf")
    fun getDevsConf(@Body body: DeviceQuery): Call<ApiEnvelope<DeviceListPayload>>

    @POST("device/saveDevConf")
    fun saveDevConf(@Body body: SaveDeviceConfigRequest): Call<ApiEnvelope<Any>>

    @POST("device/getConfScn")
    fun getConfScn(@Body body: ConfScnQuery): Call<ApiEnvelope<ConfScnPayload>>

    @POST("device/saveConf")
    fun saveConf(@Body body: SaveScnConfRequest): Call<ApiEnvelope<Any>>

    @POST("scn/handle")
    fun sceneHandle(@Body body: SceneHandleRequest): Call<ApiEnvelope<Any>>

    @POST("article/showContent")
    fun showArticle(@Body body: ArticleQuery): Call<ApiEnvelope<ArticleContent>>
}
