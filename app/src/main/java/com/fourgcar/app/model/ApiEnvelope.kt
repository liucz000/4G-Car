package com.fourgcar.app.model

class ApiEnvelope<T> {
    var code: String? = null
    var msg: String? = null
    var data: T? = null
}
