//
//  SurvayPaginationVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Manoj Gadamsetty on 10/07/19.
//  Copyright © 2019 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import NativeFeaturesCommon

class SurvayPaginationVC: UIPageViewController,UIPageViewControllerDataSource,UIPageViewControllerDelegate {

    var pageControl = UIPageControl(frame: .zero)
    var selectedIndex = 0
    var feedBackId = 0

    @IBOutlet var mHeaderView: UIView!
    @IBOutlet weak var mBackButton: UIButton!
    @IBOutlet weak var mTitleLabel: UILabel!
    
    var questions = [FeedbackQuestion]()
    public var answers = [AnswerSubmitionModel]()
    // PORT EDIT: the legacy `var obj: CollegeNotifications?` (a CoreData row of the host
    // notification list) is gone — it only fed Amplitude properties, and Amplitude is not
    // part of this port.

    static let pageNotificationSurvay = Notification.Name("pageChangedInSurvay")
    static let answerChange = Notification.Name("answerChange")

    @IBAction func BackButtonTapped(_ sender: Any) {
        let actionSheetController: UIAlertController = UIAlertController(title: kAlertEdwisely, message:kFeedbackBackAlert, preferredStyle:.alert)
        let okAction: UIAlertAction = UIAlertAction(title:kOk, style:.default) { action -> Void in
            
            // PORT EDIT: Amplitude `classroom_feedback_failed` event removed.
            
            self.navigationController?.popViewController(animated: true)
            NotificationCenter.default.removeObserver(self, name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        }
        let cancelButton: UIAlertAction = UIAlertAction(title:kCancel, style:.cancel) { action -> Void in
            actionSheetController.dismiss(animated: true, completion:nil)
        }
        actionSheetController.view.tintColor = UIColor.init(hexString:appPrimaryColor)
        actionSheetController.addAction(cancelButton)
        actionSheetController.addAction(okAction)
        self.present(actionSheetController, animated:true, completion:nil)
    }
    override func viewDidLoad() {
        super.viewDidLoad()
        self.navigationController?.navigationBar.isHidden = true
        self.tabBarController?.tabBar.isHidden = true
        navigationController?.interactivePopGestureRecognizer?.isEnabled = false

        self.view.backgroundColor = UIColor.white
        
        pageControl.numberOfPages = questions.count
        
        pageControl.translatesAutoresizingMaskIntoConstraints = false
        pageControl.currentPageIndicatorTintColor = UIColor.init(hexString:appSecondColor)
        pageControl.pageIndicatorTintColor = UIColor.lightGray.withAlphaComponent(0.8)
        pageControl.isUserInteractionEnabled = false
        
        let leading = NSLayoutConstraint(item: pageControl, attribute: .leading, relatedBy: .equal, toItem: self.view, attribute: .leading, multiplier: 1, constant: 0)
        let trailing = NSLayoutConstraint(item: pageControl, attribute: .trailing, relatedBy: .equal, toItem: self.view, attribute: .trailing, multiplier: 1, constant: 0)
        let bottom = NSLayoutConstraint(item: pageControl, attribute: .bottom, relatedBy: .equal, toItem: self.view, attribute: .bottom, multiplier: 1, constant: -15)
        
        view.insertSubview(pageControl, at: 0)
        view.bringSubviewToFront(pageControl)
        view.addConstraints([leading, trailing, bottom])
        
        // PORT EDIT: the legacy code picked the header's y from a table of device heights
        // (20 or 43) that predates every notch/Dynamic-Island size since the iPhone XS, so
        // on current phones the header sat under the status bar. Use the real top inset.
        let topInset = view.window?.safeAreaInsets.top
            ?? UIApplication.shared.connectedScenes
                .compactMap { ($0 as? UIWindowScene)?.windows.first(where: { $0.isKeyWindow }) }
                .first?.safeAreaInsets.top
            ?? 20
        mHeaderView.frame = CGRect(x: 0 , y: max(topInset, 20), width: self.view.bounds.width, height: 60)
        self.view.addSubview(mHeaderView)
        self.view.bringSubviewToFront(mHeaderView)
        
        self.dataSource = self
        self.delegate = self
        
        NotificationCenter.default.addObserver(self, selector: #selector(onNotification(notification:)), name: SurvayPaginationVC.pageNotificationSurvay , object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(onAnswerChanage(notification:)), name: SurvayPaginationVC.answerChange , object: nil)

        for qs in questions{
            let temp = AnswerSubmitionModel()
            temp.questionId = qs.id!
            answers.append(temp)
        }
        
        self.setViewControllers([self.getViewControllerAtIndex(index:self.selectedIndex)] as [UIViewController], direction: UIPageViewController.NavigationDirection.forward, animated: false, completion: nil)
        self.pageControl.currentPage = self.selectedIndex
        self.detectScreenShot {
            print("taken screenShot")
        }

    }
    func detectScreenShot(action: @escaping () -> ()) {
        let mainQueue = OperationQueue.main
        NotificationCenter.default.addObserver(forName: UIApplication.userDidTakeScreenshotNotification, object: nil, queue: mainQueue) { notification in
           // ShowAlertMessage(ErrorMessage:"Please dont take screenshot \n This may affect your Result", title:"", view:self)
            print("taken screenshot at \(Utils.sharedInstance.currentDate())")
            action()
        }
    }
    
    @objc func onNotification(notification:Notification)
    {
        let tempDict = notification.userInfo
        pageControl.currentPage = tempDict?["pageNumber"] as! Int
    }
    
    @objc func onAnswerChanage(notification:Notification)
    {
        let tempDict = notification.userInfo
        for ans in 0...answers.count-1{
            let obj = answers[ans]
            if obj.questionId == tempDict?["questionId"] as! Int{
                obj.answerId = tempDict?["answerId"] as! Int
                obj.pageIndex = tempDict?["pageindex"] as! Int
                obj.questionNumber = tempDict?["questionNum"] as! Int
                answers[ans] = obj
            }
        }
    }

    func pageViewController(_ pageViewController: UIPageViewController, viewControllerBefore viewController: UIViewController) -> UIViewController? {
        
        let pageContent: SurvayContentVC = viewController as! SurvayContentVC
        var index = pageContent.pageIndex
        if ((index == 0) || (index == NSNotFound))
        {
            return nil
        }
        index = index-1
        return getViewControllerAtIndex(index:index)
    }
    
    func pageViewController(_ pageViewController: UIPageViewController, viewControllerAfter viewController: UIViewController) -> UIViewController? {
        
        let pageContent: SurvayContentVC = viewController as! SurvayContentVC
        var index = pageContent.pageIndex
        if (index == NSNotFound)
        {
            return nil;
        }
        index = index+1
        if (index == questions.count)
        {
            return nil;
        }
        return getViewControllerAtIndex(index:index)
    }
    
    func getViewControllerAtIndex(index: NSInteger) -> SurvayContentVC
    {
        let pageContentViewController = self.storyboard?.instantiateViewController(withIdentifier: "SurvayContentVC") as! SurvayContentVC
        pageContentViewController.pageIndex = index
        pageContentViewController.questions = self.questions
        pageContentViewController.answers = self.answers
        pageContentViewController.feedBackId = self.feedBackId

        return pageContentViewController
    }
}
