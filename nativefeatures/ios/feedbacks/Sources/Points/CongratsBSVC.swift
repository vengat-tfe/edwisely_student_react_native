//
//  CongratsBS.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by TFE-002 on 07/11/24.
//

import UIKit
import FittedSheets
import NativeFeaturesCommon

class CongratsBSVC: UIViewController {
    @IBOutlet weak var vperformnanc: UIView!
    @IBOutlet weak var vpartipation: UIView!
    @IBOutlet weak var vmultiplier: UIView!
    @IBOutlet weak var vmedal: UIView!
    @IBOutlet weak var lstaticMultiplierPoints: UILabel!
    @IBOutlet weak var view_outerMedal: UIView!
    @IBOutlet weak var lmultiplier: UILabel!
    @IBOutlet weak var lstaticEarnedPoints: UILabel!
    @IBOutlet weak var learnedPoints: UILabel!
    @IBOutlet weak var lstaticPMultiplier: UILabel!
    @IBOutlet weak var lcongrats: UILabel!
    @IBOutlet weak var ldate: UILabel!
    @IBOutlet weak var bclose: UIButton!
    @IBOutlet weak var ltestName: UILabel!
    @IBOutlet weak var vdot: UIView!
    @IBOutlet weak var vtestandDate: UIView!
    
    
    @IBOutlet weak var lstaticParti: UILabel!
    
    @IBOutlet weak var lperformPointper: UILabel!
    @IBOutlet weak var lpartiPointper: UILabel!
    @IBOutlet weak var lpartiQuestAttepmt: UILabel!
    @IBOutlet weak var lperfomQuestAttepmt: UILabel!
    @IBOutlet weak var lstaticPerformPoints: UILabel!
    @IBOutlet weak var lstaticPartiPoints: UILabel!
    @IBOutlet weak var lperformPoints: UILabel!
    @IBOutlet weak var lpartiPoints: UILabel!
    @IBOutlet weak var lstaticPerform: UILabel!
    
    @IBOutlet weak var view_performance_nodata: UIView!
    @IBOutlet weak var lper_nodata: UILabel!
    @IBOutlet weak var lawaits_nodata: UILabel!
    // @IBOutlet weak var view_glitter: UIView!
    
    @IBOutlet weak var view_fluke : UIView!
    @IBOutlet weak var view_fluke_height : NSLayoutConstraint!
    @IBOutlet weak var lfluke : UILabel!
    
    @IBOutlet weak var ldynamic_medal: UILabel!
    
    @IBOutlet weak var lstaticInitiation: UILabel!
    @IBOutlet weak var lInitiationPoints: UILabel!
    @IBOutlet weak var lstaticInitiationPoints: UILabel!
    @IBOutlet weak var view_Initiation: UIView!
    
    var startValue: Int = 0
    var endValue: Int = 0
    var animationStartTime: CFTimeInterval = 0
    var animationDuration: Double = 0
    let checkFeatureIds = [3,4,10]
    let performanceFeatureIds = [4,9,10,15,16,17,18,19,20]
    let perfAwaitingFeatureIds = [1,5,6,7,21]
    var getActivityDetails : UPActivityDetailsData?
    var isMedalViewToShow:Bool = false
    override func viewDidLoad() {
        super.viewDidLoad()
        
        self.ldynamic_medal.font = UIFont(name: "Poppins-Medium", size: 14)
        self.view_outerMedal.clipsToBounds = true
        
        self.vmedal.layer.cornerRadius = 16
        self.vmedal.clipsToBounds = true
        
        self.vdot.layer.cornerRadius = self.vdot.frame.height / 2
        
        self.vperformnanc.layer.cornerRadius = 16
        self.vpartipation.layer.cornerRadius =  16
        self.vmultiplier.layer.cornerRadius = 16
        self.view_Initiation.layer.cornerRadius = 16
        self.bclose.layer.cornerRadius = 10
        self.view_performance_nodata.layer.cornerRadius = 16
        self.view_fluke.layer.cornerRadius = 10
        
        self.ltestName.font = UIFont(name: "Poppins-Regular", size: 12)
        self.ldate.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lcongrats.font = UIFont(name: "Poppins-Medium", size: 16)
        self.learnedPoints.font = UIFont(name: "Poppins-SemiBold", size: 32)
        self.lstaticEarnedPoints.font = UIFont(name: "Poppins-Regular", size: 14)
        self.lstaticPMultiplier.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lmultiplier.font = UIFont(name: "Poppins-SemiBold", size: 18)
        self.lstaticMultiplierPoints.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lstaticParti.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lstaticPerform.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lpartiPoints.font = UIFont(name: "Poppins-SemiBold", size: 24)
        self.lperformPoints.font = UIFont(name: "Poppins-SemiBold", size: 24)
        self.lperformPointper.font = UIFont(name: "Poppins-Medium", size: 12)
        self.lperfomQuestAttepmt.font = UIFont(name: "Poppins-Medium", size: 12)
        self.lpartiPointper.font = UIFont(name: "Poppins-Medium", size: 12)
        self.lpartiQuestAttepmt.font = UIFont(name: "Poppins-Medium", size: 12)
        self.bclose.titleLabel?.font = UIFont(name: "Poppins-Regular", size: 14)
        
        self.lper_nodata.font = UIFont(name: "Poppins-Regular", size: 14)
        self.lawaits_nodata.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lfluke.font = UIFont(name: "Poppins-Regular", size: 12)
        
        self.lstaticInitiation.font = UIFont(name: "Poppins-Regular", size: 14)
        self.lInitiationPoints.font = UIFont(name: "Poppins-SemiBold", size: 18)
        self.lstaticInitiationPoints.font = UIFont(name: "Poppins-Regular", size: 14)
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
            self.vmedal.applyGradientTopLeftToBottomRight(colors: [UIColor(hexString: "#1A2B63"), UIColor(hexString: "#3557C9")])
        }
        
        self.loadData()
        
        self.vtestandDate.layer.cornerRadius = self.vtestandDate.frame.height / 2
        
    }
    override func viewDidAppear(_ animated: Bool) {
        
    }
    
    
    @IBAction func bclose(_ sender: Any) {
        if self.sheetViewController?.options.useInlineMode == true {
            self.sheetViewController?.attemptDismiss(animated: true)
        } else {
            self.dismiss(animated: true, completion: nil)
        }
    }
    
    func loadData() {
        
        let participationData = self.getActivityDetails?.participationData
        let performanceData = self.getActivityDetails?.performanceData
        
        self.ltestName.text = self.getActivityDetails?.activityName
        
        self.ldate.text = Utils.sharedInstance.changeDateForUPDateTime(date: self.getActivityDetails?.achievedDate ?? Utils.sharedInstance.todayInString())
        
        rollNumber(to: self.getActivityDetails?.finalPoints ?? 0, duration: 1.5)
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            // Code to be executed after 1.3 seconds
            self.learnedPoints.text = "\(self.getActivityDetails?.finalPoints ?? 0)"
        }
        
        
        if self.getActivityDetails?.flukeDeductionPercent ?? 0 > 0 {
            
            view_fluke_height.constant = 45
            view_fluke.isHidden = false
            
        }else{
            
            view_fluke_height.constant = 0
            view_fluke.isHidden = true
            
        }
        
        let totalPoints = self.getActivityDetails?.finalPoints ?? 0
        let participationPoints = participationData?.participationPoints ?? 0
        let performancePoints = performanceData?.performancePoints ?? 0
        let performanceCalculated = self.getActivityDetails?.calculatedPerfPoints ?? 0
        
        let champ_points = self.getActivityDetails?.championPoints ?? 0
        let champ_value = self.getActivityDetails?.championValue ?? 0
        
        let totalParPerPopints = (participationData?.participationPoints ?? 0) + (performanceData?.performancePoints ?? 0)
        let streakValue = self.getActivityDetails?.streakValue ?? 0
        
        if isMedalViewToShow == true {
            self.view_outerMedal.isHidden = false
            
            if champ_points > 0 {
                if streakValue > 1.0 {
                    self.lstaticPMultiplier.text = "\(champ_points)+ Champion Points + \(self.getActivityDetails?.streakValue ?? 0)x Streak Multiplier"
                    self.lmultiplier.text = "(\(totalParPerPopints) + \(champ_points)) x \(self.getActivityDetails?.streakValue ?? 0) = \(self.getActivityDetails?.finalPoints ?? 0)"
                }else {
                    self.lstaticPMultiplier.text = "\(champ_points)+ Champion Points"
                    self.lmultiplier.text = "(\(totalParPerPopints) + \(champ_points)) = \(self.getActivityDetails?.finalPoints ?? 0)"
                }
            }else if champ_value > 0 {
                if streakValue > 1.0 {
                    self.lstaticPMultiplier.text = "\(champ_value)x Champion Multiplier \(self.getActivityDetails?.streakValue ?? 0)x Streak Multiplier"
                    self.lmultiplier.text = "\(totalParPerPopints) x \(champ_value) x \(self.getActivityDetails?.streakValue ?? 0) = \(self.getActivityDetails?.finalPoints ?? 0)"
                }else {
                    self.lstaticPMultiplier.text = "\(champ_value)x Champion Multiplier"
                    self.lmultiplier.text = "\(totalParPerPopints) x \(champ_value) = \(self.getActivityDetails?.finalPoints ?? 0)"
                }
            }else {
                self.lstaticPMultiplier.text = "\(self.getActivityDetails?.streakValue ?? 0)x Streak Multiplier"
                self.lmultiplier.text = "\(totalParPerPopints) x \(self.getActivityDetails?.streakValue ?? 0) = \(self.getActivityDetails?.finalPoints ?? 0)"
            }
            
        }else {
            self.view_outerMedal.isHidden = true
            
            self.lstaticPMultiplier.text = "\(self.getActivityDetails?.streakValue ?? 0)x Streak Multiplier"
            self.lmultiplier.text = "\(totalParPerPopints) x \(self.getActivityDetails?.streakValue ?? 0) = \(self.getActivityDetails?.finalPoints ?? 0)"
        }
        
        if self.getActivityDetails?.rank == 1 {
            if champ_points > 0 {
                self.ldynamic_medal.text = "You've earned \(champ_points) points for placing 1st!"
            }else if champ_value > 0 {
                self.ldynamic_medal.text = "You've earned a mulitplier of \(champ_value)x for placing 1st!"
            }
            
        }else if self.getActivityDetails?.rank == 2 {
            if champ_points > 0 {
                self.ldynamic_medal.text = "You've earned \(champ_points) points for placing 2nd!"
            }else if champ_value > 0 {
                self.ldynamic_medal.text = "You've earned a mulitplier of \(champ_value)x for placing 2nd!"
            }
        }else if self.getActivityDetails?.rank == 3 {
            if champ_points > 0 {
                self.ldynamic_medal.text = "You've earned \(champ_points) points for placing 3rd!"
            }else if champ_value > 0 {
                self.ldynamic_medal.text = "You've earned a mulitplier of \(champ_value)x for placing 3rd!"
            }
        }
        
        if totalPoints > 0 && streakValue > 1.0 {
            self.vmultiplier.isHidden = false
        }else {
            if self.view_outerMedal.isHidden == true {
                self.vmultiplier.isHidden = true
            }else {
                self.vmultiplier.isHidden = false
            }
        }
        
        if let points = getActivityDetails?.initiation_points, points != 0 {
            view_Initiation.isHidden = false
        } else {
            view_Initiation.isHidden = true
        }
        
        if participationData?.attemptedQues == 0 || participationData?.attemptedQues == nil {
            self.lpartiQuestAttepmt.isHidden = true
        }else {
            self.lpartiQuestAttepmt.isHidden = false
        }
        
        if performanceData?.correctAnswer == 0 || performanceData?.correctAnswer == nil {
            self.lperfomQuestAttepmt.isHidden = true
        }else {
            self.lperfomQuestAttepmt.isHidden = false
        }
        
        if getActivityDetails?.featureId == 5 || getActivityDetails?.featureId == 21 {
            self.lperfomQuestAttepmt.isHidden = true
        }else if getActivityDetails?.featureId == 8 {
            self.lpartiQuestAttepmt.isHidden = true
        }
        
        if participationPoints > 0 {
            if performancePoints > 0 {
                self.vperformnanc.isHidden = false
                self.view_performance_nodata.isHidden = true
            }else {
                if performanceCalculated > 0 {
                    self.vperformnanc.isHidden = false
                    self.view_performance_nodata.isHidden = true
                }else {
                    if perfAwaitingFeatureIds.contains(self.getActivityDetails?.featureId ?? 0) {
                        self.vperformnanc.isHidden = true
                        self.view_performance_nodata.isHidden = false
                    }else {
                        self.vperformnanc.isHidden = false
                        self.view_performance_nodata.isHidden = true
                    }
                }
            }
        }else {
            //      self.vpartipation.isHidden = true
            self.vperformnanc.isHidden = false
            self.view_performance_nodata.isHidden = true
        }
        
        if performanceFeatureIds.contains(self.getActivityDetails?.featureId ?? 0) {
            self.vperformnanc.isHidden = true
            self.view_performance_nodata.isHidden = true
        }
        
        self.lpartiPoints.text = "\(participationData?.participationPoints ?? 0)"
        self.lpartiQuestAttepmt.text = "\(participationData?.attemptedQues ?? 0) ques. attempted"
        //        self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per ques."
        
        self.lperformPoints.text = "\(performanceData?.performancePoints ?? 0)"
        self.lperfomQuestAttepmt.text = "\(performanceData?.correctAnswer ?? 0) Correct Answers"
        self.lperformPointper.text = "\(performanceData?.pointsPerQue ?? 0) points per ques."
        
        if getActivityDetails?.featureId == 7 || getActivityDetails?.featureId == 22 {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per test."
            
        }else if getActivityDetails?.featureId == 4 {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per survey."
            
        }else if getActivityDetails?.featureId == 9 {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per unit."
            
        }else if getActivityDetails?.featureId == 10 {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per feedback."
            
        }else if getActivityDetails?.featureId == 8 {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per challenge."
            
        }else {
            
            self.lpartiPointper.text = "\(participationData?.pointsPerQue ?? 0) points per ques."
            
        }
        
        if self.getActivityDetails?.seenPerfPoints == 1 {
            if self.vmultiplier.isHidden == false {
                self.addBlinkingDot()
            }
            if self.view_performance_nodata.isHidden == true {
                self.addBlinkingDot2()
            }
        }
    }
}

extension CongratsBSVC {
    
    func rollNumber(to endValue: Int, duration: Double) {
        self.startValue = 0
        self.endValue = endValue
        self.animationDuration = duration
        self.animationStartTime = CACurrentMediaTime()
        
        // Create a CADisplayLink to update the label's text each frame
        let displayLink = CADisplayLink(target: self, selector: #selector(updateLabel))
        displayLink.add(to: .main, forMode: .default)
        
        
    }
    
    // Update the label text based on the elapsed time
    @objc func updateLabel(_ displayLink: CADisplayLink) {
        let elapsedTime = CACurrentMediaTime() - animationStartTime
        if elapsedTime >= animationDuration {
            // If the animation is complete, set the final value and invalidate the display link
            learnedPoints.text = "\(endValue)"
            displayLink.invalidate()
        } else {
            // Calculate the current value based on the elapsed time and animation duration
            let percentage = elapsedTime / animationDuration
            let currentValue = Int(Double(startValue) + percentage * Double(endValue - startValue))
            learnedPoints.text = "\(currentValue)"
        }
    }
    
    
    private func addBlinkingDot() {
            let dotSize: CGFloat = 5
            let dotView = BlinkingDotView(frame: CGRect(x: 0, y: 0, width: dotSize, height: dotSize))
            dotView.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(dotView)
            dotView.startBlinking()
            NSLayoutConstraint.activate([
                dotView.leadingAnchor.constraint(equalTo: lstaticPMultiplier.trailingAnchor, constant: 5),
                dotView.centerYAnchor.constraint(equalTo: lstaticPMultiplier.centerYAnchor),
                dotView.widthAnchor.constraint(equalToConstant: dotSize),
                dotView.heightAnchor.constraint(equalToConstant: dotSize)
            ])
            
        }
        
        private func addBlinkingDot2() {
            let dotSize: CGFloat = 5
            let dotView = BlinkingDotView(frame: CGRect(x: 0, y: 0, width: dotSize, height: dotSize))
            dotView.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(dotView)
            dotView.startBlinking()
            NSLayoutConstraint.activate([
                dotView.leadingAnchor.constraint(equalTo: lstaticPerform.trailingAnchor, constant: 5),
                dotView.centerYAnchor.constraint(equalTo: lstaticPerform.centerYAnchor),
                dotView.widthAnchor.constraint(equalToConstant: dotSize),
                dotView.heightAnchor.constraint(equalToConstant: dotSize)
            ])
        }
}



class BlinkingDotView: UIView {
    private var isBlinking = false
    
    override init(frame: CGRect) {
        super.init(frame: frame)
        setupView()
    }
    
    required init?(coder: NSCoder) {
        super.init(coder: coder)
        setupView()
    }
    
    private func setupView() {
        self.backgroundColor = UIColor(hexString: "#5D65FF")
        self.layer.cornerRadius = self.frame.size.width / 2
        self.clipsToBounds = true
    }
    
    func startBlinking() {
        guard !isBlinking else { return }
        isBlinking = true
        blinkAnimation()
    }
    
    func stopBlinking() {
        isBlinking = false
        self.layer.removeAllAnimations()
    }
    
    private func blinkAnimation() {
        guard isBlinking else { return }
        UIView.animate(withDuration: 2, delay: 0, options: [.autoreverse, .repeat], animations: {
            self.backgroundColor = UIColor(hexString: "#CED1FF")
        }) { _ in
            self.backgroundColor = UIColor(hexString: "#5D65FF")
            self.blinkAnimation()
        }
    }
}
