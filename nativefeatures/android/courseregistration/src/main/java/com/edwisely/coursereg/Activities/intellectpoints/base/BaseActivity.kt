package com.edwisely.coursereg.Activities.intellectpoints.base

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.databinding.DataBindingUtil
import androidx.databinding.ViewDataBinding
import com.edwisely.coursereg.ViewModel.intellectpoints.BaseViewModel
import com.edwisely.coursereg.utils.Common_Functions
import com.edwisely.coursereg.utils.Common_SharedPreferences
import com.edwisely.coursereg.utils.MyProgressDialog

abstract class BaseActivity<T : BaseViewModel, B : ViewDataBinding> : AppCompatActivity() {
    abstract val layout: Int
    abstract val viewModel: T
    lateinit var binding: B

    var com: Common_Functions? = null
    var progressDialog: MyProgressDialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = DataBindingUtil.setContentView(this, layout)
        // The RN host app runs EDGE-TO-EDGE (targetSdk 35), which these ported activities inherit —
        // the blue header would draw UNDER the transparent status bar, so the status-bar icons overlap
        // the title. Opt each activity's window OUT of edge-to-edge so the content is inset below the
        // status bar. `window.statusBarColor` is a no-op on API 35, so the bar shows the light window
        // background → dark icons for contrast.
        WindowCompat.setDecorFitsSystemWindows(window, true)
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
        viewModel.lifecycleOwner = this
        progressDialog = MyProgressDialog(this)
        com = Common_Functions(this)
        Common_SharedPreferences.init(this)
        initViews()
        observe()
    }

    fun setStatusBarColor(color: Any?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            val window = window
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
            val finalColor = if (color is String) Color.parseColor(color) else (color as Int)
            window.statusBarColor = finalColor
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.isAppearanceLightStatusBars = true
        }
    }

    open fun initViews() {}

    open fun observe() {
        viewModel.showProgressBar.observe(this) {
            if (it == true) showProgressDialog() else dismissProgressDialog()
        }
        viewModel.showError.observe(this) {
            it?.let {
                dismissProgressDialog()
                when (it) {
                    is String -> com?.showAlertDialogOK(it)
                    is BaseViewModel.Success -> {
                        Toast.makeText(applicationContext, it.message, Toast.LENGTH_SHORT).show()
                        if (it.close) finish()
                    }
                }
            }
        }
    }

    protected fun showProgressDialog() {
        if (progressDialog?.isShowing != true) {
            progressDialog?.setCanceledOnTouchOutside(true)
            progressDialog?.show()
        }
    }

    protected fun dismissProgressDialog() {
        if (progressDialog?.isShowing == true) {
            progressDialog?.dismiss()
        }
    }

    override fun onPause() {
        super.onPause()
        dismissProgressDialog()
    }
}
