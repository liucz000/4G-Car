package com.fourgcar.app.model

class ConfScnPayload {
    var dev: DeviceInfo? = null
    var scnConf: String? = null
    var tps: TpsInfo? = null
}

class TpsInfo {
    var pub: String? = null
    var sub: String? = null
    var sid: String? = null
}

class ConfScnQuery(
    var targetId: String? = null,
    var shopId: String? = null
)

class SceneHandleRequest(
    var code: String? = null,
    var va13: String? = null,
    var categoryId: String? = null,
    var shopId: String? = null,
    var count: Int? = null
)
