package com.edwisely.coursereg.ViewModel.intellectpoints

import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.MutableLiveData
import androidx.lifecycle.ViewModel

open class BaseViewModel : ViewModel() {
    var lifecycleOwner: LifecycleOwner? = null

    val showProgressBar = MutableLiveData<Boolean>()
    val showError = MutableLiveData<Any?>()

    data class Success(val message: String?, val close: Boolean = false)
}
