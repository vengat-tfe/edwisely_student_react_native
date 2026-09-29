package com.edwisely.coursereg.Activities.intellectpoints.base

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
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
        // targetSdk 36 (Android 16) ENFORCES edge-to-edge and removed the opt-out that the old
        // `WindowCompat.setDecorFitsSystemWindows(window, true)` relied on — so these ported
        // activities drew UNDER the status + navigation bars (title/content overlap, worst on
        // 3-button-nav devices). Stay edge-to-edge and inset the root by the system-bar insets so
        // content sits between the bars. The root's own (light) background fills the bar areas, so
        // the status bar shows that background with dark icons (set below) for contrast. One
        // listener here covers every activity that extends BaseActivity.
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { view, windowInsets ->
            val bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            windowInsets
        }
        val insetsController = WindowCompat.getInsetsController(window, window.decorView)
        insetsController.isAppearanceLightStatusBars = true
        insetsController.isAppearanceLightNavigationBars = true
        viewModel.lifecycleOwner = this
        progressDialog = MyProgressDialog(this)
        com = Common_Functions(this)
        Common_SharedPreferences.init(this)
        initViews()
        observe()
    }

    // Kept for the flow activities that call it. Below API 35 the window is NOT force-edge-to-
    // edge and `window.statusBarColor` still works, so honour the requested colour there (keeps
    // the coloured status bar these activities ask for on Android <= 14). On API 35+ the setter
    // is a no-op — the status bar shows the activity's light root background instead (onCreate).
    // Dark status-bar icons are re-asserted either way.
    fun setStatusBarColor(color: Any?) {
        if (Build.VERSION.SDK_INT < 35) {
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
            @Suppress("DEPRECATION")
            window.statusBarColor = if (color is String) Color.parseColor(color) else (color as Int)
        }
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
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
