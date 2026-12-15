package com.fourgcar.app.model

class ConfScnPayload {
    var dev: DeviceInfo? = null
    var scnConf: String? = null
    var tps: TpsInfo? = null
}

class TpsInfo {
    var pub: String? = null
}

class ConfScnQuery(
    var targetId: String? = null,
    var shopId: String? = null
)
