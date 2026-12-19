package com.fourgcar.app.model

class RelayChannel(
    val type: Int,
    var name: String,
    var sta: Int,
    var mode: RelayMode,
    var offTime: Float?,
    var delay: Float?,
    var interval: Float?,
    var ddcs: Int?
)
