//
//  CourseRegGroupVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import FirebaseFirestore
import NativeFeaturesCommon

class CourseRegGroupVC: UIViewController {
    
    @IBOutlet weak var tableView: UITableView!
    @IBOutlet weak var lenrollEndsCount: UILabel!
    @IBOutlet weak var ltitle: UILabel!
    
    @IBOutlet weak var tableView_height: NSLayoutConstraint!
    @IBOutlet weak var venrollment: UIView!
    @IBOutlet weak var vnote: UIView!
    @IBOutlet weak var lstaticEnrollment: UILabel!
    @IBOutlet weak var lsem: UILabel!
    
    var courseRegistrationData: CourseRegistrationData?
    var groupModels : [CRGroup] = []
    let db = Firestore.firestore()
    
    var countdownTimer: Timer?
    var endTime : String?
    var CREnrollStatus : Int?
    var CRRestrictedGroupIds : String?
    
    
//    var academicID = "14_4_98"
    var academicID : String?
    
    var groupListener: ListenerRegistration?
    
    // PORT EDIT (leak/crash-safety): the legacy VC never detached its Firestore listener
    // or timers. A snapshot listener outlives the screen, so it keeps firing after the
    // flow is dismissed and drives UI on a table that is no longer in a window — the
    // "UITableView was told to layout its visible cells ... without being in the view
    // hierarchy" warning. In the legacy app the screen was pushed on a tab bar that
    // stayed alive, so it was merely wasteful; here the flow is dismissed outright.
    deinit {
        groupListener?.remove()
        groupListener = nil
        countdownTimer?.invalidate()
        countdownTimer = nil
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        
        ProgressView.shared.showProgressView()
        
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 20)
        self.lsem.font = UIFont(name: "Poppins-SemiBold", size: 14)
        self.lenrollEndsCount.font = UIFont(name: "Poppins-Medium", size: 16)
        self.lstaticEnrollment.font = UIFont(name: "Poppins-Regular", size: 14)
        self.venrollment.layer.cornerRadius = 12
        self.vnote.layer.cornerRadius = 12
        
        self.tableView.delegate = self
        self.tableView.dataSource = self
        self.tableView.register(CourseRegGroupTableVC.nib(), forCellReuseIdentifier: CourseRegGroupTableVC.identifier)
        
        lsem.text = "Sem \(UserManager.shared.session?.semesterId ?? 0)"
        
        academicID = "\(UserManager.shared.session?.collegeId ?? 0)_\(UserDefaults.standard.academicYearID ?? 0)_\(UserManager.shared.session?.semesterId ?? 0)"
//        academicID = "64_5_2"
        print(academicID ?? "")
        print(UserDefaults.standard.divisionID ?? 0)
        
        listenToGroups(for: "\(UserDefaults.standard.divisionID ?? 0)")
        
    }
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        Utils.sharedInstance.setStatusBarBackgroundColor(color: UIColor.init(hexString: "#5D65FF"))
        
        startCountdownTimer(timerLabel: lenrollEndsCount, endTimeString: endTime ?? "")
        
    }

    func listenToGroups(for divisionID: String) {
        // Remove previous listener if any
        groupListener?.remove()
        
        
        // Build a Set<String> from the comma-separated restricted IDs string (if provided)
        let allowedIDs: Set<String> = {
            guard let raw = CRRestrictedGroupIds, !raw.isEmpty else { return [] }
            let strings = raw
                .split(separator: ",")
                .map { $0.trimmingCharacters(in: .whitespaces) }
            return Set(strings)
        }()

        let baseRef = db.collection("course_registration_division_group_students").document(academicID ?? "")

        groupListener = baseRef.collection("divisions")
            .document(divisionID)
            .collection("groups")
            // .order(by: "group_name") // Uncomment if ordering is needed
            .addSnapshotListener { [weak self] snapshot, error in
                // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                // same instance. The legacy app left the default (main), so its completions could
                // touch UIKit directly — here that crashes with "Modifications to the layout engine
                // must not be performed from a background thread". Hop to main for the whole body.
                DispatchQueue.main.async {
                    guard let self = self else { return }

                    if let error = error {
                        print("❌ Error listening to groups: \(error.localizedDescription)")
                        return
                    }

                    if let documents = snapshot?.documents {
                        let groups = documents.compactMap { CRGroup(document: $0, divisionID: divisionID) }
                        self.groupModels = groups.filter { group in
                            !(allowedIDs.contains(group.id))
                        }
                        print("🔄 Realtime update: Loaded \(groups.count) groups for division \(divisionID)")

                        // UI Updates
                        ProgressView.shared.hideProgressView()
                        self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
                        self.tableView.reloadData {
                            self.tableView.layoutIfNeeded()
                            self.tableView_height.constant = self.tableView.contentSize.height
                        }
                    
                        if self.groupModels.isEmpty {
                            self.navigationController?.popViewController(animated: true)
                            Utils.sharedInstance.showToast("No groups available for your division!")
                        }
                    
                    } else {
                        print("⚠️ No groups found in realtime for division \(divisionID)")
                    }
                }
            }
    }
    
    func fetchGroups(for divisionID: String) {
        let baseRef = db.collection("course_registration_division_group_students").document(academicID ?? "")
        
        baseRef.collection("divisions")
            .document(divisionID)
            .collection("groups")
//            .order(by: "group_name")
            .getDocuments { [weak self] snapshot, error in
                // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                // same instance. The legacy app left the default (main), so its completions could
                // touch UIKit directly — here that crashes with "Modifications to the layout engine
                // must not be performed from a background thread". Hop to main for the whole body.
                DispatchQueue.main.async {
                    guard let self = self else { return }
                
                    if let error = error {
                        print("❌ Error fetching groups: \(error.localizedDescription)")
                        return
                    }
                
                    if let documents = snapshot?.documents {
                        let groups = documents.compactMap { CRGroup(document: $0, divisionID: divisionID) }
                        // Build a Set<String> from the comma-separated restricted IDs string (if provided)
                        let allowedIDs: Set<String> = {
                            guard let raw = self.CRRestrictedGroupIds, !raw.isEmpty else { return [] }
                            let strings = raw
                                .split(separator: ",")
                                .map { $0.trimmingCharacters(in: .whitespaces) }
                            return Set(strings)
                        }()

                        self.groupModels = groups.filter { group in
                            allowedIDs.contains(group.id)
                        }
                        print("✅ Loaded \(groups.count) groups for division \(divisionID)")
                    
                        // UI Updates
                        ProgressView.shared.hideProgressView()
                        self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
                        self.tableView.reloadData {
                            self.tableView.layoutIfNeeded()
                            self.tableView_height.constant = self.tableView.contentSize.height
                        }
                    } else {
                        print("⚠️ No groups found for division \(divisionID)")
                    }
                }
            }
    }
    
    
    func startCountdownTimer(timerLabel: UILabel, endTimeString: String) {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        
        guard let endTime = dateFormatter.date(from: endTimeString) else {
            print("Invalid end time format.")
            return
        }
        
        let currentTime = Date()
        let remainingTimeInterval = endTime.timeIntervalSince(currentTime)
        
        if remainingTimeInterval <= 0 {
            print("End time has already passed.")
            timerLabel.text = "00:00:00"
            return
        }
        
        countdownTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] timer in
            self?.updateCountdown(endTime: endTime, timerLabel: timerLabel)
        }
    }

    func updateCountdown(endTime: Date, timerLabel: UILabel) {
        let currentTime = Date()
        let remainingTimeInterval = endTime.timeIntervalSince(currentTime)
        
        if remainingTimeInterval <= 0 {
            countdownTimer?.invalidate()
            timerLabel.text = "00:00:00"
            return
        }
        
        let totalSeconds = Int(remainingTimeInterval)
        let days = totalSeconds / 86400
        let hours = (totalSeconds % 86400) / 3600
        let minutes = (totalSeconds % 3600) / 60
        let seconds = totalSeconds % 60
        
        // Format the label based on day count
        if days > 1 {
            timerLabel.text = String(format: "%d days %02d:%02d:%02d", days, hours, minutes, seconds)
        } else if days == 1 {
            timerLabel.text = String(format: "1 day %02d:%02d:%02d", hours, minutes, seconds)
        } else {
            timerLabel.text = String(format: "%02d:%02d:%02d", hours, minutes, seconds)
        }
    }
    
    @IBAction func bback(_ sender: Any) {
        self.navigationController?.popViewController(animated: true)
    }
}
    
extension CourseRegGroupVC:UITableViewDataSource,UITableViewDelegate {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return  groupModels.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupTableVC", for: indexPath) as! CourseRegGroupTableVC
        
        let obj = groupModels[indexPath.row]
        cell.ltitle.text = obj.name
        cell.ldesc.text = obj.subjectName
        
        return cell
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        
        if CREnrollStatus == 1 {
            
            let storyBoard : UIStoryboard = UIStoryboard(name: "CourseRegistration", bundle:nil)
            let nextViewController = storyBoard.instantiateViewController(withIdentifier: "CourseRegChooseFaultyVC") as! CourseRegChooseFaultyVC
            nextViewController.endTime = endTime
            nextViewController.targetGroupID = groupModels[indexPath.row].id
            nextViewController.GroupName = groupModels[indexPath.row].name
            nextViewController.csmIds = groupModels[indexPath.row].csmIds
            nextViewController.divisionID = groupModels[indexPath.row].divisionID
            nextViewController.courseRegistrationData = self.courseRegistrationData
            self.navigationController?.pushViewController(nextViewController, animated: true)
            
        }else{
            let storyBoard : UIStoryboard = UIStoryboard(name: "CourseRegistration", bundle:nil)
            let nextViewController = storyBoard.instantiateViewController(withIdentifier: "CourseRegGroupItemVC") as! CourseRegGroupItemVC
            nextViewController.endTime = endTime
            nextViewController.targetGroupID = groupModels[indexPath.row].id
            nextViewController.GroupName = groupModels[indexPath.row].name
            nextViewController.csmIds = groupModels[indexPath.row].csmIds
            nextViewController.divisionID = groupModels[indexPath.row].divisionID
            nextViewController.courseRegistrationData = self.courseRegistrationData
            self.navigationController?.pushViewController(nextViewController, animated: true)
        }
    }
}

struct CRGroup {
    let id: String
    let name: String
    let csmIds: String
    let divisionID: String
    let subjectName: String
    
    init?(document: DocumentSnapshot, divisionID: String) {
        let data = document.data()
        guard let name = data?["group_name"] as? String else { return nil }
        guard let csmIds = data?["college_subject_mapping_ids"] as? String else { return nil }
        guard let subjectName = data?["subject_names"] as? String else { return nil }
        self.id = document.documentID
        self.name = name
        self.csmIds = csmIds
        self.divisionID = divisionID
        self.subjectName = subjectName
    }
}

