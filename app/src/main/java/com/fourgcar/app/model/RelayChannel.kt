package com.fourgcar.app.model

class RelayChannel(
    val type: Int,
    val name: String,
    var sta: Int,
    val mode: RelayMode,
    val offTime: Float?,
    val delay: Float?,
    val interval: Float?,
    val ddcs: Int?
)
