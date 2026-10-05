//
//  CourseRegChooseFaultyVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import FirebaseFirestore
// PORT EDIT: `import Lottie` removed — the legacy file imported it but never used a
// Lottie view (the success animation here is CRSuccess.gif via SDWebImage), so the pod
// does not depend on lottie-ios.
//
// PORT EDIT: `import SDWebImage` ADDED. The legacy file calls `sd_setImage(with:)` in
// configureGif() with no import — that compiled only because the legacy app links its
// pods WITHOUT `use_frameworks!`, which makes every ObjC pod header globally visible to
// Swift in the target. This app links Firebase (and therefore everything) as static
// FRAMEWORKS, where SDWebImage is a real module and the import is required.
import SDWebImage
import NativeFeaturesCommon

class CourseRegChooseFaultyVC: UIViewController {
    @IBOutlet weak var vsubmit: UIView!
    @IBOutlet weak var tableView: UITableView!
    @IBOutlet weak var lenrollEndsCount: UILabel!
    @IBOutlet weak var ltitle: UILabel!
    
    @IBOutlet weak var tableView_height: NSLayoutConstraint!
    @IBOutlet weak var venrollment: UIView!
    @IBOutlet weak var lstaticEnrollment: UILabel!
    @IBOutlet weak var lsem: UILabel!
    
    @IBOutlet weak var scrollView : UIScrollView!
    
    var courseRegistrationData: CourseRegistrationData?
    var subjectsList = [SubjectsList]()
    var subjectsList1 = [SubjectsList]()
    
    var subjectsListbucket = [GroupOfSubjectWithSections]()
    
    let db = Firestore.firestore()
    var subjectListModel : [CRSubject] = []
    
    var countdownTimer: Timer?
    var endTime : String?
    
    var targetGroupID : String?
    var GroupName : String?
    
    var csmIds : String?
    var divisionID : String?
    
    var academicID : String?
    
    var subjectListener: ListenerRegistration?
    var sectionListeners: [ListenerRegistration] = []
    
    var studentSubjects: [StudentSubject] = []
    
    var isFirstTime = true
    
    var isPartiallyUpdate : Bool?

    /// PORT EDIT (duplicate-submit guard).
    ///
    /// Submit is not instant: it claims Redis slots, then runs a multi-document Firestore
    /// transaction, and only then shows the success overlay — seconds in which the button
    /// stayed live. Each extra tap ran the WHOLE thing again, claiming another seat and
    /// writing the student's enrolment a second time.
    ///
    /// A loader alone does not fix this: taps queued in the same run loop are delivered
    /// before the overlay window is on screen. This flag is the actual guard; the loader
    /// is the feedback.
    private var isSubmitting = false

    /// Enters the submitting state: blocks re-entry, dims the button, shows the loader.
    private func beginSubmitting() {
        isSubmitting = true
        vsubmit?.isUserInteractionEnabled = false
        vsubmit?.alpha = 0.6
        ProgressView.shared.showProgressView()
    }

    /// Leaves it. Called on EVERY failure path — a stuck flag would leave the student
    /// unable to retry a submit that legitimately failed.
    private func endSubmitting() {
        isSubmitting = false
        vsubmit?.isUserInteractionEnabled = true
        vsubmit?.alpha = 1
        ProgressView.shared.hideProgressView()
    }
    
    @IBOutlet var view_success: UIView!
    @IBOutlet weak var view_success_subView: UIView!
    @IBOutlet weak var view_success_animtaion: UIImageView!
    @IBOutlet weak var view_success_ltimetable: UILabel!
    
    @IBOutlet weak var view_success_ltitle: UILabel!
    @IBOutlet weak var view_success_ldesc: UILabel!
    
    var ContainerView = UIView()
    let window = UIWindow(frame: UIScreen.main.bounds)
    let screenSize = UIScreen.main.bounds
    
    var timer: Timer?
    
    // PORT EDIT (leak/crash-safety): see CourseRegGroupVC.deinit. This screen holds the
    // 5-second slot-refresh timer AND the countdown; a timer that outlives the VC keeps
    // firing getAllData against a dismissed screen.
    deinit {
        subjectListener?.remove()
        subjectListener = nil
        sectionListeners.forEach { $0.remove() }
        sectionListeners.removeAll()
        timer?.invalidate()
        timer = nil
        countdownTimer?.invalidate()
        countdownTimer = nil
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        
        ProgressView.shared.showProgressView()
        
        view_success_subView.layer.cornerRadius = 24
        view_success_ltimetable.layer.cornerRadius = 12
        view_success_ltimetable.clipsToBounds = true
        
        self.view_success_ltitle.font = UIFont(name: "Poppins-SemiBold", size: 16)
        self.view_success_ldesc.font = UIFont(name: "Poppins-Regular", size: 16)
        self.view_success_ltimetable.font = UIFont(name: "Poppins-Regular", size: 14)
        
        self.vsubmit.layer.cornerRadius = 12
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 20)
        self.lsem.font = UIFont(name: "Poppins-SemiBold", size: 14)
        self.lenrollEndsCount.font = UIFont(name: "Poppins-Medium", size: 16)
        self.lstaticEnrollment.font = UIFont(name: "Poppins-Regular", size: 14)
        self.venrollment.layer.cornerRadius = 12
        
        self.tableView.delegate = self
        self.tableView.dataSource = self
        self.tableView.register(CourseRegGroupItemTableVC.nib(), forCellReuseIdentifier: CourseRegGroupItemTableVC.identifier)
        
        self.tableView.register(CourseRegSectionGroupItemTableVC.nib(), forCellReuseIdentifier: CourseRegSectionGroupItemTableVC.identifier)
        
        let x1 = screenSize.width - screenSize.width
        let y1 = screenSize.height - 620
        
        self.view_success.frame = CGRect(x: (x1 / 2), y: (y1 / 2), width: screenSize.width , height: 620)
        
        ContainerView.frame = window.frame
        ContainerView.center = window.center
        ContainerView.backgroundColor = .black.withAlphaComponent(0.4)
        
        self.ContainerView.removeFromSuperview()
        
        lsem.text = "Sem \(UserManager.shared.session?.semesterId ?? 0)"
        
        academicID = "\(UserManager.shared.session?.collegeId ?? 0)_\(UserDefaults.standard.academicYearID ?? 0)_\(UserManager.shared.session?.semesterId ?? 0)"
        
//        academicID = "64_5_2"
        
        fetchSubjectDetails(forStudentId: "\(UserManager.shared.session?.userId ?? 0)", regId: academicID ?? "") { subjects in
            self.studentSubjects = subjects
            
            self.fetchSubjectsFilteredByGroup()
        }
        
    }
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        Utils.sharedInstance.setStatusBarBackgroundColor(color: UIColor.init(hexString: "#5D65FF"))
        startCountdownTimer(timerLabel: lenrollEndsCount, endTimeString: endTime ?? "")
    }
    
    func configureGif() {
        if let gifPath = Bundle.main.path(forResource: "CRSuccess", ofType: "gif") {
            let gifURL = URL(fileURLWithPath: gifPath)
            view_success_animtaion.sd_setImage(with: gifURL)
        }
    }
    
    
    override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            stopTimer()
        }
    
    func fetchSubjectDetails(forStudentId studentId: String, regId: String, completion: @escaping ([StudentSubject]) -> Void) {
        let db = Firestore.firestore()
        let subjectsRef = db.collection("course_registration_students")
                            .document(regId)
                            .collection("students")
                            .document(studentId)
                            .collection("subjects")

        subjectsRef.getDocuments { (querySnapshot, error) in
            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
            // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
            // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
            // same instance. The legacy app left the default (main), so its completions could
            // touch UIKit directly — here that crashes with "Modifications to the layout engine
            // must not be performed from a background thread". Hop to main for the whole body.
            DispatchQueue.main.async {
                if let error = error {
                    print("Error fetching subjects: \(error)")
                    completion([])
                    return
                }

                var result: [StudentSubject] = []

                for document in querySnapshot?.documents ?? [] {
                    // PORT EDIT: the legacy lines were
                    //     guard let data = (document as AnyObject).data() else { continue }
                    //     let subjectId = (document as AnyObject).documentID
                    // The `as AnyObject` cast dropped the static type and relied on ObjC
                    // dynamic member lookup. That compiled in the legacy app but is
                    // AMBIGUOUS here ("ambiguous use of 'documentID'"): this target links
                    // several modules that declare a `documentID`, and dynamic lookup has
                    // no way to choose between them.
                    //
                    // `document` is already a QueryDocumentSnapshot, which types both
                    // members precisely — `data()` returns a non-optional [String: Any] and
                    // `documentID` a non-optional String, so the guard and the `?? "0"`
                    // fallback are both gone as dead code rather than changed behaviour.
                    let data = document.data()
                    let subjectId = document.documentID
                    let csmId = data["csm_id"] as? String ?? ""
                    let subjectName = data["subject_name"] as? String ?? ""
                    let facultyName = data["faculty_name"] as? String ?? ""

                    let subject = StudentSubject(subjectId: subjectId, csmId: csmId, subjectName: subjectName, facultyName: facultyName)
                    result.append(subject)
                }

                completion(result)
            }
        }
    }

    @IBAction func bclose(_ sender: Any) {

        self.ContainerView.removeFromSuperview()

        // PORT EDIT: the legacy app walked the nav stack for MainDashBoardVC and popped
        // back to it. Here the dashboard is a React Native screen underneath this
        // presented flow, so "back to the dashboard" is a dismiss of the whole flow.
        CRHostNavigationController.dismissFlow(from: self)

    }
    
//    func listenToSubjectsFilteredByGroup() {
//        // Clear previous listeners
//        subjectListener?.remove()
//        sectionListeners.forEach { $0.remove() }
//        sectionListeners.removeAll()
//        if self.isFirstTime {
//            self.subjectsList.removeAll()
//        }
//        
//        let baseRef = db.collection("course_registration_subjects").document(academicID)
//        
//        subjectListener = baseRef.collection("subjects").addSnapshotListener { [weak self] (subjectSnapshot, error) in
//            guard let self = self else { return }
//            guard let subjectDocs = subjectSnapshot?.documents else {
//                print("❌ No subjects found.")
//                return
//            }
//            
//            if self.isFirstTime {
//                self.subjectsList.removeAll()
//            }
//            
//            for subjectDoc in subjectDocs {
//                if let csmIdArray = self.csmIds?.components(separatedBy: ","),
//                   !csmIdArray.contains(subjectDoc.documentID) {
//                    continue
//                }
//                
//                let subjectID = subjectDoc.documentID
//                let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
//                let subjectRef = baseRef.collection("subjects").document(subjectID)
//                let groupRef = subjectRef.collection("groups").document(self.targetGroupID ?? "")
//                
//                let sectionListener = groupRef.collection("sections").addSnapshotListener { sectionSnapshot, error in
//                    guard let sectionDocs = sectionSnapshot?.documents else {
//                        print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
//                        return
//                    }
//
//                    var allFaculty = [ChooseFaulty]()
//                    
//                    for sectionDoc in sectionDocs {
//                        let sectionID = sectionDoc.documentID
//                        let sectionName = sectionDoc.get("section_name") as? String ?? "Unknown Section"
//                        let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
//                        let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                        let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//                        let facultyName = sectionDoc.get("faculty_names") as? String ?? "Unknown"
//
//                        let model = ChooseFaulty(
//                            facultyName: facultyName,
//                            slots: totalSlots - bandOccupiedSlots,
//                            occupiedSlots: occupiedSlots,
//                            bandOccupiedSlots: bandOccupiedSlots,
//                            sectionId: sectionID,
//                            sectionName: sectionName
//                        )
//                        allFaculty.append(model)
//                    }
//                    
//                    if !self.isFirstTime {
//                        
//                        for i in 0..<self.subjectsList.count {
//                            if self.subjectsList[i].subjectId == subjectID {
//                                for j in 0..<allFaculty.count {
//                                        self.subjectsList[i].selectedSlots = allFaculty[j].slots
//                                        // Update faculty's slots
////                                    if self.subjectsList[i].faulty[j].sectionId == allFaculty[j].sectionId {
//                                        self.subjectsList[i].faulty[j].slots = allFaculty[j].slots
//                                        self.subjectsList[i].faulty[j].occupiedSlots = allFaculty[j].occupiedSlots
//                                        self.subjectsList[i].faulty[j].bandOccupiedSlots = allFaculty[j].bandOccupiedSlots
////                                    }
//                                }
//                            }
//                        }
//                        
//                    }else{
//                        
//                        // Update or replace subject in subjectsList
//                        if let index = self.subjectsList.firstIndex(where: { $0.subjects == subjectName }) {
//                            self.subjectsList[index].faulty = allFaculty
//                        } else {
//                            let subjectModel = SubjectsList(subjects: subjectName, faulty: allFaculty, isexpend: false)
//                            self.subjectsList.append(subjectModel)
//                        }
//                    }
//                    
//                    // UI Updates
//                    ProgressView.shared.hideProgressView()
//                    self.tableView.reloadData()
//                    self.tableView.layoutIfNeeded()
//                    self.tableView_height.constant = self.tableView.contentSize.height
//                }
//                self.sectionListeners.append(sectionListener)
//            }
//        }
//    }
    
//    func listenToSubjectsFilteredByGroup() {
//        // Clear previous listeners
//        subjectListener?.remove()
//        sectionListeners.forEach { $0.remove() }
//        sectionListeners.removeAll()
//        
//        if isFirstTime {
//            self.subjectsList.removeAll()
//        }
//
//        let baseRef = db.collection("course_registration_subjects").document(academicID)
//
//        subjectListener = baseRef.collection("subjects").addSnapshotListener { [weak self] (subjectSnapshot, error) in
//            guard let self = self else { return }
//            guard let subjectDocs = subjectSnapshot?.documents else {
//                print("❌ No subjects found.")
//                return
//            }
//
//            if self.isFirstTime {
//                self.subjectsList.removeAll()
//            }
//
//            for subjectDoc in subjectDocs {
//                if let csmIdArray = self.csmIds?.components(separatedBy: ","),
//                   !csmIdArray.contains(subjectDoc.documentID) {
//                    continue
//                }
//
//                let subjectID = subjectDoc.documentID
//                let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
//                let subjectRef = baseRef.collection("subjects").document(subjectID)
//                let groupRef = subjectRef.collection("groups").document(self.targetGroupID ?? "")
//
//                let sectionListener = groupRef.collection("sections").addSnapshotListener { sectionSnapshot, error in
//                    guard let sectionDocs = sectionSnapshot?.documents else {
//                        print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
//                        return
//                    }
//
//                    var allFaculty = [ChooseFaulty]()
//
//                    for sectionDoc in sectionDocs {
//                        let sectionID = sectionDoc.documentID
//                        let sectionName = sectionDoc.get("section_name") as? String ?? "Unknown Section"
//                        let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
//                        let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                        let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//                        let facultyName = sectionDoc.get("faculty_names") as? String ?? "Unknown"
//                        let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
//
//                        let model = ChooseFaulty(
//                            facultyName: facultyName,
//                            facultyID: facultyID,
//                            slots: totalSlots - bandOccupiedSlots,
//                            occupiedSlots: occupiedSlots,
//                            bandOccupiedSlots: bandOccupiedSlots,
//                            sectionId: sectionID,
//                            sectionName: sectionName
//                        )
//                        allFaculty.append(model)
//                    }
//
//                    if !self.isFirstTime {
//                        if let index = self.subjectsList.firstIndex(where: { $0.subjectId == subjectID }) {
//                            for newFaculty in allFaculty {
//                                if let faultyIndex = self.subjectsList[index].faulty.firstIndex(where: { $0.sectionId == newFaculty.sectionId }) {
//                                    self.subjectsList[index].faulty[faultyIndex].slots = newFaculty.slots
//                                    self.subjectsList[index].faulty[faultyIndex].occupiedSlots = newFaculty.occupiedSlots
//                                    self.subjectsList[index].faulty[faultyIndex].bandOccupiedSlots = newFaculty.bandOccupiedSlots
//                                }
//                            }
//                        }
//                    } else {
//                        if let index = self.subjectsList.firstIndex(where: { $0.subjectId == subjectID }) {
//                            self.subjectsList[index].faulty = allFaculty
//                        } else {
//                            let subjectModel = SubjectsList(subjects: subjectName, subjectId: subjectID, faulty: allFaculty, isexpend: false)
//                            self.subjectsList.append(subjectModel)
//                        }
//                    }
//
//                    // UI update on main thread
//                    DispatchQueue.main.async {
//                        ProgressView.shared.hideProgressView()
//                        self.tableView.reloadData()
//                        self.tableView.layoutIfNeeded()
//                        self.tableView_height.constant = self.tableView.contentSize.height
//                    }
//                }
//                
//                self.sectionListeners.append(sectionListener)
//            }
//            
//        }
//    }
    
//    func fetchSubjectsFilteredByGroup() {
//        
//        let baseRef = db.collection("course_registration_subjects").document(academicID ?? "")
//        
//        baseRef.collection("subjects").getDocuments { [weak self] (subjectSnapshot, error) in
//            guard let self = self else { return }
//            guard let subjectDocs = subjectSnapshot?.documents else {
//                print("❌ No subjects found.")
//                return
//            }
//            
//            let sortedSubjectDocs = subjectDocs.sorted { $0.documentID < $1.documentID }
//            
//            for subjectDoc in subjectDocs {
//                
//                if let csmIdArray = csmIds?.components(separatedBy: ","),
//                   !csmIdArray.contains(subjectDoc.documentID) {
//                    continue // skip if it's not in the allowed list
//                }
//                
//                let subjectID = subjectDoc.documentID
//                let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
//                let subjectRef = baseRef.collection("subjects").document(subjectID)
//                let groupRef = subjectRef.collection("groups").document(targetGroupID ?? "")
//                
//                // Fetch sections under this group
//                groupRef.collection("sections").getDocuments { sectionSnapshot, error in
//                    guard let sectionDocs = sectionSnapshot?.documents else {
//                        print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
//                        return
//                    }
//                    
//                    var allFaculty = [ChooseFaulty]()
//                    let dispatchGroup = DispatchGroup()
//                    
//                    for sectionDoc in sectionDocs {
//                        let sectionID = sectionDoc.documentID
//                        let sectionName = sectionDoc.get("section_name") as? String ?? ""
//                        let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
//                        let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                        let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//                        let facultyName = sectionDoc.get("faculty_names") as? String ?? ""
//                        let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
//                        
//                        let key = "\(sectionID)_\(subjectID)_\(UserDefaults.standard.performanceBand ?? 1)"
//                        let model = ChooseFaulty(facultyName: facultyName,facultyID: facultyID, slots: totalSlots - bandOccupiedSlots,occupiedSlots: occupiedSlots,bandOccupiedSlots: bandOccupiedSlots, sectionId: sectionID,sectionName: sectionName,redis_key: key)
//                        allFaculty.append(model)
//                        
//                    }
//                    
//                    // Once all faculty loaded, build subject model
//                    dispatchGroup.notify(queue: .main) {
//                        let subjectModel = SubjectsList(subjects: subjectName,subjectId: subjectID, faulty: allFaculty, isexpend: false,isEntrolled: false)
//                        self.subjectsList.append(subjectModel)
//                        print(self.subjectsList)
//                        // Update UI
//                        ProgressView.shared.hideProgressView()
//                        self.tableView.reloadData()
//                        self.tableView.layoutIfNeeded()
//                        self.tableView_height.constant = self.tableView.contentSize.height
//                        
//                        self.getAllData()
//                    }
//                }
//            }
//        }
//    }
    
    func fetchSubjectsFilteredByGroup() {
        
        subjectsList.removeAll()
        ProgressView.shared.showProgressView()
        
        let baseRef = db.collection("course_registration_subjects").document(academicID ?? "")
        
        baseRef.collection("subjects").getDocuments { [weak self] (subjectSnapshot, error) in
            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
            // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
            // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
            // same instance. The legacy app left the default (main), so its completions could
            // touch UIKit directly — here that crashes with "Modifications to the layout engine
            // must not be performed from a background thread". Hop to main for the whole body.
            DispatchQueue.main.async {
                guard let self = self else { return }
                guard let subjectDocs = subjectSnapshot?.documents else {
                    print("❌ No subjects found.")
                    ProgressView.shared.hideProgressView()
                    return
                }
            
                let sortedSubjectDocs = subjectDocs.sorted { $0.documentID < $1.documentID }
            
                for subjectDoc in sortedSubjectDocs {
                
                    if let csmIdArray = self.csmIds?.components(separatedBy: ","),
                       !csmIdArray.contains(subjectDoc.documentID) {
                        continue
                    }
                
                    let student_ids = subjectDoc.get("student_ids") as? String ?? ""
                    let studentIdArray = student_ids.components(separatedBy: ",")
                    if studentIdArray.contains("\(UserManager.shared.session?.userId ?? 0)") {
                        continue
                    }
                
                    let subjectID = subjectDoc.documentID
                    let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
                    let subjectRef = baseRef.collection("subjects").document(subjectID)
                    let groupRef = subjectRef.collection("groups").document(self.targetGroupID ?? "")
                
                    let outerGroup = DispatchGroup()
                    outerGroup.enter()
                
                    var bucket_available: Int = 0
                    var bucket_id: String = ""
                    var bucket_is_elective: Int = 0
                    var bucket_rule_max: Int = 0
                    var bucket_rule_min: Int = 0
                    var group_slots: Int = 0
                    var group_id: String = ""
                    var section_selection: String = ""
                
                    groupRef.getDocument { (document, error) in
                        // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                    // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                    // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                    // same instance. The legacy app left the default (main), so its completions could
                    // touch UIKit directly — here that crashes with "Modifications to the layout engine
                    // must not be performed from a background thread". Hop to main for the whole body.
                        DispatchQueue.main.async {
                            if let document = document, document.exists {
                                let data = document.data()
                                bucket_available = data?["bucket_available"] as? Int ?? 0
                                bucket_id = data?["bucket_id"] as? String ?? "0"
                                bucket_is_elective = data?["bucket_is_elective"] as? Int ?? 0
                                bucket_rule_max = data?["bucket_rule_max"] as? Int ?? 0
                                bucket_rule_min = data?["bucket_rule_min"] as? Int ?? 0
                                group_slots = data?["group_slots"] as? Int ?? 0
                                group_id = data?["group_id"] as? String ?? "0"
                                section_selection = data?["section_selection"] as? String ?? ""
                            } else {
                                print("⚠️ Group doc error for \(subjectName): \(error?.localizedDescription ?? "nil")")
                                ProgressView.shared.hideProgressView()
                            }
                            outerGroup.leave()
                        }
                    }
                
                    outerGroup.notify(queue: .main) {
                        groupRef.collection("sections").getDocuments { sectionSnapshot, error in
                            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                        // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                        // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                        // same instance. The legacy app left the default (main), so its completions could
                        // touch UIKit directly — here that crashes with "Modifications to the layout engine
                        // must not be performed from a background thread". Hop to main for the whole body.
                            DispatchQueue.main.async {
                                guard let sectionDocs = sectionSnapshot?.documents else {
                                    print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
                                    return
                                }
                        
                                var allFaculty = [ChooseFaulty]()
                        
                                for sectionDoc in sectionDocs {
                                    let sectionID = sectionDoc.documentID
                                    let sectionName = sectionDoc.get("section_name") as? String ?? ""
                                    let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
                                    let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
                                    let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
                                    let facultyName = sectionDoc.get("faculty_names") as? String ?? ""
                                    let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
                            
                                    let key: String
                                    if bucket_available == 1 && bucket_is_elective == 0  {
                                        if group_slots > 0 {
                                            key = "\(subjectID)_\(group_id)"
                                        }else {
                                            key = "\(subjectID)"
                                        }
                                    } else {
                                        key = "\(sectionID)_\(subjectID)_\(UserDefaults.standard.performanceBand ?? 1)"
                                    }
                            
                                    let model = ChooseFaulty(
                                        facultyName: facultyName,
                                        facultyID: facultyID,
                                        slots: totalSlots - bandOccupiedSlots,
                                        occupiedSlots: occupiedSlots,
                                        bandOccupiedSlots: bandOccupiedSlots,
                                        sectionId: sectionID,
                                        sectionName: sectionName,
                                        redis_key: key
                                    )
                                    allFaculty.append(model)
                                }
                        
                                let sectionOrder = section_selection.components(separatedBy: ",")

                                allFaculty = self.reorderFaculty(
                                    original: allFaculty,
                                    sectionOrder: sectionOrder
                                )
                        
                                let subjectModel = SubjectsList(
                                    subjects: subjectName,
                                    subjectId: subjectID,
                                    faulty: allFaculty,
                                    isexpend: false,
                                    isEntrolled: false,
                                    bucket_available: bucket_available,
                                    bucket_id: bucket_id,
                                    bucket_is_elective: bucket_is_elective,
                                    bucket_rule_max: bucket_rule_max,
                                    bucket_rule_min: bucket_rule_min,
                                    section_selection: section_selection
                                )
                        
                                self.subjectsList.append(subjectModel)
                                self.getAllData()
                                self.startTimer()
                            }
                        }
                    }
                }
            }
        }
    }
    
    func reorderFaculty(
        original: [ChooseFaulty],
        sectionOrder: [String]
    ) -> [ChooseFaulty] {

        // Preserve original index
        let indexed = original.enumerated().map { ($0.offset, $0.element) }

        // Fast lookup
        let orderMap = Dictionary(
            uniqueKeysWithValues: sectionOrder.enumerated().map { ($0.element, $0.offset) }
        )

//        let aOrder = orderMap[a.1.sectionId]
//        let bOrder = orderMap[b.1.sectionId]

        let sorted = indexed.sorted { a, b in
            guard let aSectionId = a.1.sectionId, let bSectionId = b.1.sectionId else {
                // If either sectionId is nil, preserve the original order
                return a.0 < b.0
            }
            let aOrder = orderMap[aSectionId]
            let bOrder = orderMap[bSectionId]
            switch (aOrder, bOrder) {
            case let (i?, j?):
                return i < j
            case (_?, nil):
                return true
            case (nil, _?):
                return false
            default:
                return a.0 < b.0
            }
        }

        return sorted.map { $0.1 }
    }
    
    func startTimer() {
            // Stop if already running
            stopTimer()
            
            // Start new timer
            timer = Timer.scheduledTimer(withTimeInterval: 8.0, repeats: true) { [weak self] _ in
                
                let subList = self?.subjectsListbucket
                            .compactMap { $0.subjects }
                            .flatMap { $0 }
                        
                self?.subjectsList = subList ?? []
                
                self?.getAllData()
            }
        }
    
    func stopTimer() {
            if let t = timer {
                t.invalidate()
                timer = nil
            }
        }
    
    func getAllData()  {
        
        var redis_key = ""
        
        for sub in subjectsList {
            for sec in sub.faulty {
                if let key = sec.redis_key {
                    redis_key += "\(key),"
                }
            }
        }
        
        let perams : [String : Any] = [
            "redis_key" : redis_key
            ]
        
        WebServices.shared.apiGetWithoutToken(serviceName:APIs.getCourseRegistrationCacheData, parameters:perams)
        { [self] (response) in
            switch(response.result) {
            case .success(_):
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    if (dic?["statusCode"] as? Int) == 200 {
                        let getModel = response.data.flatMap { try? JSONDecoder().decode(CRCacheData.self, from: $0) }
                        
//                        subjectsList.sort {
//                            (Int($0.subjectId ?? "") ?? 0) < (Int($1.subjectId ?? "") ?? 0)
//                        }
                        
                        let mappingOrder = csmIds?.components(separatedBy: ",")
                        
                        subjectsList.sort {
                            let firstIndex = mappingOrder?.firstIndex(of: $0.subjectId ?? "0")
                            let secondIndex = mappingOrder?.firstIndex(of: $1.subjectId ?? "0")
                            
                            switch (firstIndex, secondIndex) {
                            case let (a?, b?): return a < b            // both found → compare order
                            case (_?, nil):     return true            // first found, second not → first before
                            case (nil, _?):     return false           // second found, first not → second before
                            case (nil, nil):    return false           // both not found → keep original order
                            }
                        }
                        
                        for i in 0..<subjectsList.count {
                            for j in 0..<subjectsList[i].faulty.count {
                                let key = subjectsList[i].faulty[j].redis_key ?? ""
                                if let newSlot = getModel?.data?[key] {
                                    subjectsList[i].faulty[j].slots = newSlot
                                    
                                    if subjectsList[i].selectedRedis_key == key {
                                        subjectsList[i].selectedSlots = newSlot
                                    }
                                    
                                }
                            }
                        }
                        
//                        for index in studentSubjects.indices {
//                            for s in subjectsList.indices {
//                                if studentSubjects[index].subjectId == subjectsList[s].subjectId {
//                                    subjectsList[s].selectedFaculty = studentSubjects[index].facultyName
//                                    subjectsList[s].isEntrolled = true
//                                }
//                            }
//                        }
                        
                        let groupedSubjects = groupSubjectsForUI(from: subjectsList)
                        subjectsListbucket = groupedSubjects
                        
                        self.tableView.reloadData()
                        self.tableView.layoutIfNeeded()
                        self.tableView_height.constant = self.tableView.contentSize.height
                        
                    }
                }
                ProgressView.shared.hideProgressView()
                break
            case .failure(_):
                let error = response.result.error as NSError?
                print("error " + (error?.localizedDescription ?? "unknown"))
                ProgressView.shared.hideProgressView()
                ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
        
    }
    
//    func groupSubjectsForUI(from subjectsList: [SubjectsList]) -> [GroupOfSubjectWithSections] {
//        var result: [GroupOfSubjectWithSections] = []
//        
//        // 1. Group where bucket_available == 1 && bucket_id != 0
//        let groupableSubjects = subjectsList.filter { $0.bucket_available == 1 && ($0.bucket_id ?? "0") != "0" }
//        let grouped = Dictionary(grouping: groupableSubjects) { $0.bucket_id ?? "-1" }
//
//        // Append grouped items
//        for (bucketId, subjects) in grouped {
//            result.append(GroupOfSubjectWithSections(bucketId: bucketId, subjects: subjects))
//        }
//
//        // 2. Add non-groupable items as single-entry groups
//        let ungroupedSubjects = subjectsList.filter { $0.bucket_available != 1 || ($0.bucket_id ?? "0") == "0" }
//        for subject in ungroupedSubjects {
//            result.append(GroupOfSubjectWithSections(bucketId: subject.bucket_id ?? "0", bucket_rule_min:1, bucket_rule_max:1, subjects: [subject]))
//        }
//        
//        return result
//    }
    
    func groupSubjectsForUI(from subjectsList: [SubjectsList]) -> [GroupOfSubjectWithSections] {
        var result: [GroupOfSubjectWithSections] = []
        var seenBucketIds: [String] = []
        var grouped: [String: [SubjectsList]] = [:]
        
        // 1. Group where bucket_available == 1 && bucket_id != 0
        for var subject in subjectsList {
            if subject.bucket_available == 1, let bucketId = subject.bucket_id, bucketId != "0" {
                if grouped[bucketId] == nil {
                    grouped[bucketId] = []
                    seenBucketIds.append(bucketId) // preserve insertion order
                }
                if subject.bucket_is_elective == -1 {
                    subject.isSelected = true
                    subject.isGroupedLinked = true
                }
                grouped[bucketId]?.append(subject)
            }
        }
        
        // Append grouped items in original order
        for bucketId in seenBucketIds {
            if let subjects = grouped[bucketId] {
                result.append(GroupOfSubjectWithSections(bucketId: bucketId, subjects: subjects))
            }
        }
        
        // 2. Add non-groupable items as single-entry groups (preserves order from subjectsList)
        for subject in subjectsList {
            if subject.bucket_available != 1 || (subject.bucket_id ?? "0") == "0" {
                result.append(GroupOfSubjectWithSections(
                    bucketId: subject.bucket_id ?? "0",
                    bucket_rule_min: 1,
                    bucket_rule_max: 1,
                    subjects: [subject]
                ))
            }
        }
        
        return result
    }

    
    
//    func updateGroupInfo(
//        regID: String,
//        divisionID: String,
//        groupID: String
//    ) {
//        let groupRef = db
//            .collection("course_registration_division_group_students")
//            .document(regID)
//            .collection("divisions")
//            .document(divisionID)
//            .collection("groups")
//            .document(groupID)
//        
//        db.runTransaction({ (transaction, errorPointer) -> Any? in
//            let groupDoc: DocumentSnapshot
//            do {
//                groupDoc = try transaction.getDocument(groupRef)
//            } catch let error as NSError {
//                errorPointer?.pointee = error
//                return nil
//            }
//            
//            let currentEnrolled = groupDoc.get("students_enrolled") as? Int ?? 0
//            let newEnrolled = currentEnrolled + 1
//            
//            transaction.updateData([
//                "students_enrolled": newEnrolled
//            ], forDocument: groupRef)
//            
//            return nil
//        }) { (_, error) in
//            if let error = error {
//                print("❌ Failed to update group student info: \(error.localizedDescription)")
//            } else {
//                print("✅ Successfully updated group student info and incremented students_enrolled")
//            }
//        }
//    }
//
//    
//    func updateGroupStudentInfo(
//        regID: String,
//        divisionID: String,
//        groupID: String,
//        studentID: String
//    ) {
//        let studentRef = db
//            .collection("course_registration_division_group_students")
//            .document(regID)
//            .collection("divisions")
//            .document(divisionID)
//            .collection("groups")
//            .document(groupID)
//            .collection("students")
//            .document(studentID)
//        
//        let data: [String: Any] = [
//            "student_name": UserManager.shared.session?.name ?? "",
//            "roll_number": UserDefaults.standard.rollNo ?? "",
//            "department_name": UserManager.shared.session?.department_name ?? ""
//        ]
//        
//        studentRef.setData(data, merge: true) { error in
//            if let error = error {
//                print("❌ Failed to set/update student: \(error.localizedDescription)")
//            } else {
//                print("✅ Student info saved: \(data)")
//            }
//        }
//    }
//    
//    func updateStudentInfo(
//        regID: String,
//        divisionID: String,
//        groupID: String,
//        studentID: String
//    ) {
//        let studentRef = db
//            .collection("course_registration_students")
//            .document(regID)
//            .collection("students")
//            .document(studentID)
//        
//        let data: [String: Any] = [
//            "student_name": UserManager.shared.session?.name ?? "",
//            "roll_number": UserDefaults.standard.rollNo ?? "",
//            "department_name": UserManager.shared.session?.department_name ?? "",
//            "group_name": GroupName ?? "",
//            "group_id": targetGroupID ?? "",
//            "division_id": divisionID,
//            "enrolled_status": 2
//        ]
//        
//        studentRef.setData(data, merge: true) { error in
//            if let error = error {
//                print("❌ Failed to set/update student: \(error.localizedDescription)")
//            } else {
//                print("✅ Student info saved: \(data)")
//                
//                self.updateSubjectInfo(regID: self.academicID, studentID: "\(UserManager.shared.session?.userId ?? 0)")
//            }
//        }
//    }
//    
//    func updateSubjectInfo(
//        regID: String,
//        studentID: String
//    ) {
//        
//        for subject in subjectsList {
//            
//            let studentRef = db
//                .collection("course_registration_students")
//                .document(regID)
//                .collection("students")
//                .document(studentID)
//                .collection("subjects")
//                .document(subject.subjectId ?? "0")
//            
//            let data: [String: Any] = [
//                "csm_id": subject.subjectId ?? "0",
//                "faculty_name": subject.selectedFaculty ?? "0",
//                "subject_name": subject.subjects ?? "0"
//            ]
//            
//            studentRef.setData(data, merge: true) { error in
//                if let error = error {
//                    print("❌ Failed to set/update student: \(error.localizedDescription)")
//                } else {
//                    print("✅ Student info saved: \(data)")
//                }
//            }
//        }
//    }
//    
////    func updateSlotsInfo(
////        regID: String,
////        divisionID: String,
////        groupID: String,
////        studentID: String
////    ) {
////        for subject in subjectsList {
////            guard let selectedFaculty = subject.selectedFaculty else { continue }
////            
////            // Find the matching section
////            if let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) {
////                let studentRef = db
////                    .collection("course_registration_subjects")
////                    .document(regID)
////                    .collection("subjects")
////                    .document(subject.subjectId ?? "0")
////                    .collection("groups")
////                    .document(groupID)
////                    .collection("sections")
////                    .document(matchingSection.sectionId ?? "0")
////                
////                let data: [String: Any] = [
////                    "band_1_occupied_slots": (matchingSection.bandOccupiedSlots ?? 0) + 1,
////                    "occupied_slots": (matchingSection.occupiedSlots ?? 0) + 1
////                ]
////                
////                studentRef.setData(data, merge: true) { error in
////                    if let error = error {
////                        print("❌ Failed to set/update student: \(error.localizedDescription)")
////                    } else {
////                        print("✅ Student info saved: \(data)")
////                    }
////                }
////            } else {
////                print("⚠️ No matching section found for selected faculty: \(selectedFaculty)")
////            }
////        }
////    }
//    
//    func updateSlotsInfo(
//        regID: String,
//        divisionID: String,
//        groupID: String,
//        studentID: String
//    ) {
//        for subject in subjectsList {
//            guard let selectedFaculty = subject.selectedFaculty else { continue }
//            
//            if let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) {
//                let sectionRef = db
//                    .collection("course_registration_subjects")
//                    .document(regID)
//                    .collection("subjects")
//                    .document(subject.subjectId ?? "0")
//                    .collection("groups")
//                    .document(groupID)
//                    .collection("sections")
//                    .document(matchingSection.sectionId ?? "0")
//
//                db.runTransaction({ (transaction, errorPointer) -> Any? in
//                    let sectionSnapshot: DocumentSnapshot
//                    do {
//                        sectionSnapshot = try transaction.getDocument(sectionRef)
//                    } catch let fetchError as NSError {
//                        errorPointer?.pointee = fetchError
//                        return nil
//                    }
//                    
//                    let currentBandSlots = sectionSnapshot.get("band_1_occupied_slots") as? Int ?? 0
//                    let currentOccupiedSlots = sectionSnapshot.get("occupied_slots") as? Int ?? 0
//                    
//                    transaction.updateData([
//                        "band_1_occupied_slots": currentBandSlots + 1,
//                        "occupied_slots": currentOccupiedSlots + 1
//                    ], forDocument: sectionRef)
//                    
//                    return nil
//                }) { (_, error) in
//                    if let error = error {
//                        print("❌ Failed transaction: \(error.localizedDescription)")
//                    } else {
//                        print("✅ Successfully updated slot counts for section \(matchingSection.sectionId ?? "-")")
//                    }
//                }
//            }
//        }
//    }
//
//    
//    func updateStudentInfoTofaculty(
//        regID: String,
//        divisionID: String,
//        groupID: String,
//        studentID: String
//    ) {
//        for subject in subjectsList {
//            guard let selectedFaculty = subject.selectedFaculty else { continue }
//            
//            // Find the matching section
//            if let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) {
//                
//                let facultyIDsString = matchingSection.facultyID ?? ""
//                let facultyIDs = facultyIDsString
//                    .split(separator: ",")
//                    .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
//                
//                let data: [String: Any] = [
//                    "student_name": UserManager.shared.session?.name ?? "",
//                    "roll_number": UserDefaults.standard.rollNo ?? ""
//                ]
//                
//                for facultyID in facultyIDs {
//                    let studentRef = db
//                        .collection("course_registration_subjects")
//                        .document(regID)
//                        .collection("subjects")
//                        .document(subject.subjectId ?? "0")
//                        .collection("groups")
//                        .document(groupID)
//                        .collection("sections")
//                        .document(matchingSection.sectionId ?? "0")
//                        .collection("faculty")
//                        .document(facultyID)
//                        .collection("students")
//                        .document(studentID)
//                    
//                    studentRef.setData(data, merge: true) { error in
//                        if let error = error {
//                            print("❌ Failed to set/update student for facultyID \(facultyID): \(error.localizedDescription)")
//                        } else {
//                            print("✅ Student info saved under facultyID \(facultyID): \(data)")
//                        }
//                    }
//                }
//            }
//        }
//    }
    
//    func registerStudentTransaction(
//        regID: String,
//        divisionID: String,
//        groupID: String,
//        studentID: String
//    ) {
//        let groupRef = db
//            .collection("course_registration_division_group_students")
//            .document(regID)
//            .collection("divisions")
//            .document(divisionID)
//            .collection("groups")
//            .document(groupID)
//
//        let studentMainRef = db
//            .collection("course_registration_students")
//            .document(regID)
//            .collection("students")
//            .document(studentID)
//
//        let studentGroupRef = groupRef
//            .collection("students")
//            .document(studentID)
//
//        let studentName = UserManager.shared.session?.name ?? ""
//        let rollNumber = UserDefaults.standard.rollNo ?? ""
//        let department = UserManager.shared.session?.department_name ?? ""
//        let groupName = GroupName ?? ""
//        let targetGroup = targetGroupID ?? ""
//
//        let studentBasicData: [String: Any] = [
//            "student_name": studentName,
//            "roll_number": rollNumber,
//            "department_name": department,
//            "group_name": groupName,
//            "group_id": targetGroup,
//            "division_id": divisionID,
//            "enrolled_status": 2
//        ]
//
//        let studentGroupData: [String: Any] = [
//            "student_name": studentName,
//            "roll_number": rollNumber,
//            "department_name": department
//        ]
//
//        db.runTransaction({ [self] (transaction, errorPointer) -> Any? in
//            // 1. Update student enrollment count in group
//            let groupDoc: DocumentSnapshot
//            do {
//                groupDoc = try transaction.getDocument(groupRef)
//            } catch let error as NSError {
//                errorPointer?.pointee = error
//                return nil
//            }
//
//            let currentEnrolled = groupDoc.get("students_enrolled") as? Int ?? 0
//            transaction.updateData(["students_enrolled": currentEnrolled + 1], forDocument: groupRef)
//
//            // 2. Update student info in main student collection
//            transaction.setData(studentBasicData, forDocument: studentMainRef, merge: true)
//
//            // 3. Update student info in group collection
//            transaction.setData(studentGroupData, forDocument: studentGroupRef, merge: true)
//
//            // 4. Update subject list under student
//            for subject in self.subjectsList {
//                let subjectID = subject.subjectId ?? "0"
//                let facultyName = subject.selectedFaculty ?? "0"
//                let subjectName = subject.subjects ?? "0"
//
//                let subjectRef = studentMainRef
//                    .collection("subjects")
//                    .document(subjectID)
//
//                let subjectData: [String: Any] = [
//                    "csm_id": subjectID,
//                    "faculty_name": facultyName,
//                    "subject_name": subjectName
//                ]
//
//                transaction.setData(subjectData, forDocument: subjectRef, merge: true)
//
//                // 5. Update slot count in section
//                if let selectedFaculty = subject.selectedFaculty,
//                   let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) {
//
//                    let sectionRef = self.db
//                        .collection("course_registration_subjects")
//                        .document(regID)
//                        .collection("subjects")
//                        .document(subjectID)
//                        .collection("groups")
//                        .document(groupID)
//                        .collection("sections")
//                        .document(matchingSection.sectionId ?? "0")
//
//                    let sectionDoc: DocumentSnapshot
//                    do {
//                        sectionDoc = try transaction.getDocument(sectionRef)
//                    } catch let fetchError as NSError {
//                        errorPointer?.pointee = fetchError
//                        return nil
//                    }
//
//                    let currentBandSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                    let currentOccupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//
//                    transaction.updateData([
//                        "band_1_occupied_slots": currentBandSlots + 1,
//                        "occupied_slots": currentOccupiedSlots + 1
//                    ], forDocument: sectionRef)
//
//                    // 6. Update student info under each faculty
//                    let facultyIDs = (matchingSection.facultyID ?? "")
//                        .split(separator: ",")
//                        .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
//
//                    for facultyID in facultyIDs {
//                        let facultyStudentRef = db
//                            .collection("course_registration_subjects")
//                            .document(regID)
//                            .collection("subjects")
//                            .document(subjectID)
//                            .collection("groups")
//                            .document(groupID)
//                            .collection("sections")
//                            .document(matchingSection.sectionId ?? "0")
//                            .collection("faculty")
//                            .document(facultyID)
//                            .collection("students")
//                            .document(studentID)
//
//                        transaction.setData([
//                            "student_name": studentName,
//                            "roll_number": rollNumber
//                        ], forDocument: facultyStudentRef, merge: true)
//                    }
//                }
//            }
//
//            return nil
//        }) { (_, error) in
//            if let error = error {
//                print("❌ Transaction failed: \(error.localizedDescription)")
//            } else {
//                print("✅ All student registration data updated in one transaction.")
//                
//            }
//        }
//    }
    
    func registerStudentTransaction(
        regID: String,
        divisionID: String,
        groupID: String,
        studentID: String,
        updateStatus : Int,
        status : Bool
    ) {
        let studentName = UserManager.shared.session?.name ?? ""
        let rollNumber = UserDefaults.standard.rollNo ?? ""
        let department = UserManager.shared.session?.department_name ?? ""
        let groupName = GroupName ?? ""
        let targetGroup = targetGroupID ?? ""
        
        db.runTransaction({ [self] (transaction, errorPointer) -> Any? in
            
            // === READS FIRST ===
            
            // 1. Read group doc
            let groupRef = db
                .collection("course_registration_division_group_students")
                .document(regID)
                .collection("divisions")
                .document(divisionID)
                .collection("groups")
                .document(groupID)
            
            let groupDoc: DocumentSnapshot
            do {
                groupDoc = try transaction.getDocument(groupRef)
            } catch let error as NSError {
                errorPointer?.pointee = error
                return nil
            }
            
            var sectionDocs: [DocumentReference: DocumentSnapshot] = [:]
            var facultyUpdates: [(DocumentReference, [String: Any])] = []
            
            // 2. Read section docs needed
            for subejctData in subjectsListbucket {
                for subject in subejctData.subjects ?? [] {
                    guard let selectedFaculty = subject.selectedFaculty,
                          let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) else {
                        continue
                    }
                    
                    let sectionRef = db
                        .collection("course_registration_subjects")
                        .document(regID)
                        .collection("subjects")
                        .document(subject.subjectId ?? "0")
                        .collection("groups")
                        .document(groupID)
                        .collection("sections")
                        .document(matchingSection.sectionId ?? "0")
                    
                    let sectionDoc: DocumentSnapshot
                    do {
                        sectionDoc = try transaction.getDocument(sectionRef)
                        sectionDocs[sectionRef] = sectionDoc
                    } catch let error as NSError {
                        errorPointer?.pointee = error
                        return nil
                    }
                    
                    // Collect faculty refs to update
                    let facultyIDs = (matchingSection.facultyID ?? "")
                        .split(separator: ",")
                        .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                    
                    let facultyStudentRef = db
                        .collection("course_registration_subjects")
                        .document(regID)
                        .collection("subjects")
                        .document(subject.subjectId ?? "0")
                        .collection("groups")
                        .document(groupID)
                        .collection("sections")
                        .document(matchingSection.sectionId ?? "0")
                        .collection("students")
                        .document(studentID)
                    
                    let facultyData: [String: Any] = [
                        "student_name": studentName,
                        "roll_number": rollNumber,
                        "band_id" : UserDefaults.standard.performanceBand ?? 0,
                        "band_name" : "Band \(UserDefaults.standard.performanceBand ?? 0)"
                    ]
                    
                    facultyUpdates.append((facultyStudentRef, facultyData))
                }
            }
            
            // === WRITES AFTER ALL READS ===
            
            // 1. Update group count
            let currentEnrolled = groupDoc.get("students_enrolled") as? Int ?? 0
            transaction.updateData(["students_enrolled": currentEnrolled + 1], forDocument: groupRef)
            
            // 2. Update main student info
            let studentMainRef = db
                .collection("course_registration_students")
                .document(regID)
                .collection("students")
                .document(studentID)
            
            let studentMainData: [String: Any] = [
                "student_name": studentName,
                "roll_number": rollNumber,
                "department_name": department,
                "group_name": groupName,
                "group_id": targetGroup,
                "division_id": divisionID,
                "is_enrolled": updateStatus,
                "groups_csm_ids": csmIds ?? 0,
                "submitted_time": FieldValue.serverTimestamp()
            ]
            transaction.setData(studentMainData, forDocument: studentMainRef, merge: true)
            
            // 3. Update student in group
            let studentGroupRef = groupRef
                .collection("students")
                .document(studentID)
            
            let studentGroupData: [String: Any] = [
                "student_name": studentName,
                "roll_number": rollNumber,
                "department_name": department,
                "band_id" : UserDefaults.standard.performanceBand ?? 0,
                "band_name" : "Band \(UserDefaults.standard.performanceBand ?? 0)"
            ]
            transaction.setData(studentGroupData, forDocument: studentGroupRef, merge: true)
            
            // 4. Update student subjects
            for subejctData in subjectsListbucket {
                for subject in subejctData.subjects ?? [] {
                    
                    guard let selectedFaculty = subject.selectedFaculty,
                          let matchingSection = subject.faulty.first(where: { $0.facultyName == selectedFaculty }) else {
                        continue
                    }
                    
                    let subjectRef = studentMainRef
                        .collection("subjects")
                        .document(subject.subjectId ?? "0")
                    
                    let subjectData: [String: Any] = [
                        "csm_id": subject.subjectId ?? "0",
                        "faculty_name": subject.selectedFaculty ?? "0",
                        "subject_name": subject.subjects ?? "0",
                        "faculty_id": subject.selectedFacultyID ?? "0",
                        "section_id": subject.selectedSectionId ?? "0",
                        "section_name": subject.selectedSectionName ?? "0"
    //                    "subject_code": subject.subjects ?? "0"
                    ]
                    
                    transaction.setData(subjectData, forDocument: subjectRef, merge: true)
                }
            }
            
            // 5. Update section slot counts
            for (sectionRef, sectionDoc) in sectionDocs {
                let totalBandSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
                let currentBandSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
                let currentOccupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
                
//                let BandSlots = totalBandSlots - currentBandSlots
//                if BandSlots == 0 {
//                    errorPointer?.pointee = NSError(domain: "TransactionError", code: 1001, userInfo: [
//                        NSLocalizedDescriptionKey: "Faculty slot is full. Please choose another."
//                    ])
//                    return nil
//                }
                
                // 🚫 Exit transaction if full
//                if currentBandSlots >= totalBandSlots {
//                    self.fetchSubjectsFilteredByGroup1()
//                    errorPointer?.pointee = NSError(domain: "TransactionError", code: 1002, userInfo: [
//                        NSLocalizedDescriptionKey: "Faculty slot is full. Please choose another."
//                    ])
//                    return nil
//                }
                
                transaction.updateData([
                    "band_1_occupied_slots": currentBandSlots + 1,
                    "occupied_slots": currentOccupiedSlots + 1
                ], forDocument: sectionRef)
            }
            
            // 6. Update student info under faculty
            for (facultyRef, facultyData) in facultyUpdates {
                transaction.setData(facultyData, forDocument: facultyRef, merge: true)
            }
            
            return nil
        }) { (_, error) in
            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
            // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
            // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
            // same instance. The legacy app left the default (main), so its completions could
            // touch UIKit directly — here that crashes with "Modifications to the layout engine
            // must not be performed from a background thread". Hop to main for the whole body.
            DispatchQueue.main.async {
                if let error = error {
                    print("❌ Transaction failed: \(error.localizedDescription)")
                    self.endSubmitting()
                    Utils.sharedInstance.showToast("\(error.localizedDescription)")
                } else {
                print("✅ Successfully registered student in a single transaction.")
                ProgressView.shared.hideProgressView()
//                Utils.sharedInstance.showToast("Successfully updated.")
                
//                let isAllEnrolled = self.subjectsList1.allSatisfy { $0.isEntrolled == true }
                if status == true {
//                    for controller in self.navigationController!.viewControllers as Array {
//                        if controller.isKind(of: MainDashBoardVC.self) {
//                            self.navigationController!.popToViewController(controller, animated: true)
//                            break
//                        }
//                    }
                    if self.courseRegistrationData?.individually_reopened == 1 {
                        self.callAPIForIndividuallyOpened()
                    }else {
                        self.showSuccessOverlay()
                    }
                }else{
                    
                    self.subjectsList = self.subjectsList1
                    
                    self.tableView.reloadData()
                    self.tableView.layoutIfNeeded()
                    self.tableView_height.constant = self.tableView.contentSize.height
                    
                }
                
                }
            }
        }
    }
    
    @IBAction func bback(_ sender: Any) {
        
        if isPartiallyUpdate == true {

            // PORT EDIT: see `bclose` — the legacy pop-to-dashboard becomes a dismiss,
            // because the dashboard is React Native underneath this presented flow.
            // Reached when a submit partially succeeded, so the student must not be
            // able to walk back into a now-stale selection screen.
            CRHostNavigationController.dismissFlow(from: self)

        }else{
            self.navigationController?.popViewController(animated: true)
        }
    }
    
    @IBAction func bsubmit(_ sender: Any) {

        // Ignore taps while a submit is already in flight — see `isSubmitting`.
        guard !isSubmitting else { return }
        beginSubmitting()

        subjectsList1 = subjectsList
        
        subjectsList = subjectsList.filter { subject in
            return subject.faulty.contains { $0.slots != 0 }
        }
        
//        if let _ = subjectsList.first(where: { $0.selectedFaculty == nil || $0.selectedFaculty == "" || $0.selectedSlots == 0 }) {
//            Utils.sharedInstance.showToast("Please select faculty for all subjects")
//        } else {
//           // updateAllData()
//        }
        
        var isAnyInvalidSubject = false

        for group in subjectsListbucket {
            guard let subjects = group.subjects else { continue }

            // Check special case: bucket_rule_min == 0 AND bucket_is_elective == 0
            let isSpecialCase = (group.bucket_rule_min ?? 1) == 0 &&
                                subjects.first?.bucket_is_elective == 0
            
            let arrayTemp : NSMutableArray = NSMutableArray()
            for subject in subjects {
                // Skip validation if it's the special case
//                if subject.selectedFaculty?.isEmpty != false || subject.selectedSlots == 0 {
////                    if !isSpecialCase {
////                        isAnyInvalidSubject = true
////                        break
////                    }
//                    arrayTemp.add(subject.selectedSectionId ?? "")
//                }
                
                if subject.selectedSectionId != "" && subject.selectedSectionId != nil {
//                    if !isSpecialCase {
//                        isAnyInvalidSubject = true
//                        break
//                    }
                    arrayTemp.add(subject.selectedSectionId ?? "")
                }
            }
            
            if arrayTemp.count == 0 && group.subjects?.first?.bucket_available == 1 && group.subjects?.first?.bucket_rule_min == 0 {
                isAnyInvalidSubject = true
            }else if arrayTemp.count >= group.bucket_rule_min ?? 1 {
                isAnyInvalidSubject = true
            }else {
                isAnyInvalidSubject = false
                break
            }

          //  if isAnyInvalidSubject { break }
        }

        if !isAnyInvalidSubject {
            Utils.sharedInstance.showToast("Please select faculty for all subjects")
        } else {
           // Utils.sharedInstance.showToast("Ready to hit api")
             updateAllData()
        }
    }
    
    func updateAllData()  {
        
        ProgressView.shared.showProgressView()
        
        
        var redis_key = ""
        
//        for subjectData in self.subjectsListbucket {
//            for i in (0..<(subjectData.subjects?.count ?? 0)).reversed() {
//                if subjectData.subjects?[i].isEntrolled == true {
//                    subjectData.subjects.remove(at: i)
//                }
//            }
//        }
        
        
        for subjectData in self.subjectsListbucket {
            for sub in subjectData.subjects ?? [] {
                for sec in sub.faulty {
                    if (sec.facultyName == sub.selectedFaculty) && (sec.sectionId == sub.selectedSectionId) {
                        if let key = sec.redis_key {
                            redis_key += "\(key),"
                        }
                    }
                }
            }
        }
        
        if redis_key.hasSuffix(",") {
            redis_key.removeLast()
        }
        
        let perams : [String : Any] = [
            "redis_key" : redis_key
            ]
        
        WebServices.shared.apiGetWithoutToken(serviceName:APIs.updateCourseRegistrationCacheData, parameters:perams)
        { [self] (response) in
            switch(response.result) {
            case .success(_):
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    if (dic?["statusCode"] as? Int) == 200 {
                        let getModel = response.data.flatMap { try? JSONDecoder().decode(CRUpdate.self, from: $0) }
                        
                        
                        ProgressView.shared.showProgressView()
                        
//                        for i in (0..<subjectsList.count).reversed() {
//                            if let key = subjectsList[i].selectedRedis_key,
//                               let canUpdate = getModel?.results?[key]?.canUpdate {
//                                
//                                if canUpdate == false {
//                                    subjectsList.remove(at: i)
//                                }
//                            }
//                        }
                        
                        for i in 0..<subjectsListbucket.count {
                            for j in 0..<(subjectsListbucket[i].subjects?.count ?? 0) {
                                if let key = subjectsListbucket[i].subjects?[j].selectedRedis_key,
                                   let canUpdate = getModel?.results?[key]?.canUpdate {
                                    
                                    subjectsListbucket[i].subjects?[j].isEntrolled = canUpdate
                                    
                                    if canUpdate == false {
                                        let newValue = getModel?.results?[key]?.newValue ?? 0
                                        subjectsListbucket[i].subjects?[j].selectedSlots = newValue
                                        subjectsListbucket[i].subjects?[j].isexpend = true
                                        
                                        for s in 0..<(subjectsListbucket[i].subjects?[j].faulty.count ?? 0) {
                                            if subjectsListbucket[i].subjects?[j].selectedFaculty == subjectsListbucket[i].subjects?[j].faulty[s].facultyName {
                                                subjectsListbucket[i].subjects?[j].faulty[s].slots = newValue
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        
                     //   let isAllEnrolled = subjectsList1.allSatisfy { $0.isEntrolled == true }
                        let subjectUpdateStatus = (getModel?.canUpdateFirestore ?? false) ? 2 : 1
                        
                        if getModel?.canUpdateFirestore == true {
                            self.isPartiallyUpdate = true
                            self.registerStudentTransaction(regID: academicID ?? "", divisionID: divisionID ?? "0", groupID: targetGroupID ?? "0", studentID: "\(UserManager.shared.session?.userId ?? 0)", updateStatus: subjectUpdateStatus, status: getModel?.canUpdateFirestore ?? true)
                        }else{
                            
                           // self.subjectsList = self.subjectsList1
                            ProgressView.shared.hideProgressView()
                            self.tableView.reloadData()
                            self.tableView.layoutIfNeeded()
                            self.tableView_height.constant = self.tableView.contentSize.height
                            
                            self.endSubmitting()
                            ShowAlertMessage(ErrorMessage: "The selected faculty slots are full.Please select another option.", title:kError, view:self)
                            
                        }
                        
                        
                    }else{
                        // Slot claim rejected — nothing was committed, so let them retry.
                        self.endSubmitting()
                    }
                } else {
                    // Unparseable body: same as above, nothing was committed.
                    self.endSubmitting()
                }
                
                break
            case .failure(_):
                let error = response.result.error as NSError?
                print("error " + (error?.localizedDescription ?? "unknown"))
                self.endSubmitting()
                ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
    }
    
    /// Shows the enrolment success overlay (the CRSuccess GIF + "view timetable" panel).
    ///
    /// Factored out of the two places that used to inline it so EVERY completed-enrolment
    /// path ends here — see callAPIForIndividuallyOpened.
    func showSuccessOverlay() {
        DispatchQueue.main.async {
            // Enrolment is committed. Drop the loader but deliberately do NOT release
            // `isSubmitting`: from here the only way out is closing the overlay, and a
            // re-enabled Submit behind it would let a stray tap enrol a second time.
            ProgressView.shared.hideProgressView()
            self.configureGif()
            self.ContainerView.addSubview(self.view_success)
            self.view.addSubview(self.ContainerView)
        }
    }

    /// Migrates an individually-reopened student back into RDS after they enrol.
    ///
    /// ⚠️ NEVER BLOCKS THE STUDENT. By the time this runs the Firestore transaction has
    /// already committed — they ARE enrolled, and their seats are taken. This call is
    /// backend housekeeping, so whatever it returns (non-200, unparseable body, network
    /// failure) the flow still shows the success overlay and lets them out.
    ///
    /// The legacy version only continued on `status == 200`; every other outcome left the
    /// student on a dead screen with no success UI and no way forward, despite a
    /// successful enrolment. Failures are logged for the backend rather than shown,
    /// because there is nothing the student can do about them.
    func callAPIForIndividuallyOpened() {
        // WebServices bails BEFORE invoking the completion handler when offline (see its
        // `failOffline`), so without this the student would be stranded on a dead screen
        // exactly as in the non-200 case — enrolled, with no way forward. Short-circuit
        // to the same continue-anyway path.
        guard WebServices.shared.isNetworkReachable() else {
            print("⚠️ migrate_reopened_student_to_rds skipped: offline "
                  + "— enrolment already committed, continuing.")
            showSuccessOverlay()
            return
        }

        ProgressView.shared.showProgressView()
        let perams = [
            "function_name": "migrate_reopened_student_to_rds",
            "student_id": "\(UserManager.shared.session?.userId ?? 0)",
            "college_id": (UserManager.shared.session?.collegeId ?? 0),
            "academic_year_id": "\(UserDefaults.standard.academicYearID ?? 0)",
            "semester_id": "\(UserManager.shared.session?.semesterId ?? 0)",
            "env": APIs.lamdaBaseURL
        ] as [String : Any]

        WebServices.shared.apiPostJSONEncoding(serviceName:APIs.updateCourseRegistrationForIndividuallyOpened, parameters:perams) { [weak self] (response) in
            ProgressView.shared.hideProgressView()

            switch response.result {
            case .success:
                let dic = response.result.value as? NSDictionary
                // Accepts BOTH spellings: the two sibling Lambdas answer with `statusCode`,
                // only this one was coded against `status`.
                let statusValue = (dic?["status"] as? Int) ?? (dic?["statusCode"] as? Int)
                if statusValue != 200 {
                    print("⚠️ migrate_reopened_student_to_rds returned \(String(describing: statusValue)) "
                          + "— enrolment already committed, continuing. Body: "
                          + "\(String(describing: response.result.value))")
                }
            case .failure:
                let error = response.result.error as NSError?
                print("⚠️ migrate_reopened_student_to_rds failed: "
                      + (error?.localizedDescription ?? "unknown")
                      + " — enrolment already committed, continuing.")
            }

            // Every path continues.
            self?.showSuccessOverlay()
        }
    }
    
    @objc func bchooseFaculty(_ sender:UIButton){
        
        self.isFirstTime = false
        let buttonPosition = sender.convert(CGPoint.zero, to: self.tableView)
        if let indexPath = self.tableView.indexPathForRow(at: buttonPosition) {
//            self.subjectsListbucket[indexPath.row].subjects!.first?.isexpend = self.subjectsList[indexPath.row].isexpend == true ? false:true
            
            var subjectData = self.subjectsListbucket[indexPath.row].subjects?.first
            if subjectData?.isexpend == true {
                subjectData?.isexpend = false
            }else {
                subjectData?.isexpend = true
            }
            self.subjectsListbucket[indexPath.row].subjects = [subjectData!]
            
            self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            self.tableView.reloadData()
            self.tableView.layoutIfNeeded()
            self.tableView_height.constant = self.tableView.contentSize.height
            
            if indexPath.row == self.subjectsListbucket.count - 1 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [self] in
                    let bottomOffset = CGPoint(x: 0, y: scrollView.contentSize.height - scrollView.bounds.size.height + scrollView.contentInset.bottom)
                    if bottomOffset.y > 0 {
                        scrollView.setContentOffset(bottomOffset, animated: true)
                    }
                }
            }
        }
    }
    
    func scrollToLastSubject() {
        let lastIndex = IndexPath(row: self.subjectsList.count - 1, section: 0)
        self.tableView.scrollToRow(at: lastIndex, at: .top, animated: true)
    }
    
//    func scrollToBottom(of view: UIView, in scrollView: UIScrollView) {
//        
//        if let buttonSuperview = view {
//            let buttonFrame = view.convert(yourButton.frame, to: scrollView)
//            let topPadding: CGFloat = 20 // adjust as needed
//
//            let visibleOffset = CGPoint(x: 0, y: max(buttonFrame.origin.y - topPadding, 0))
//
//            scrollView.setContentOffset(visibleOffset, animated: true)
//        }
//        
//    }
    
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
}

extension CourseRegChooseFaultyVC: CourseRegSectionGroupItemTableVCDelegate{
    
    func didReloadOfView(index: Int, subjectsList: [SubjectsList]) {
        
        self.subjectsListbucket[index].subjects = subjectsList
        
        self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
        self.tableView.reloadData()
        self.tableView.layoutIfNeeded()
        self.tableView_height.constant = self.tableView.contentSize.height
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [self] in
            let bottomOffset = CGPoint(x: 0, y: self.scrollView.contentSize.height - self.scrollView.bounds.size.height + self.scrollView.contentInset.bottom)
            if bottomOffset.y > 0 {
               // self.scrollView.setContentOffset(bottomOffset, animated: true)
            }
        }
    }
    
    
}
extension CourseRegChooseFaultyVC:UITableViewDataSource,UITableViewDelegate {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return  subjectsListbucket.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        
        let subjectsListCount = subjectsListbucket[indexPath.row].subjects ?? []
        
        if subjectsListCount.count > 1 {
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegSectionGroupItemTableVC", for: indexPath) as! CourseRegSectionGroupItemTableVC
            cell.tag = 0
            cell.ltitle.text = GroupName
            cell.isEnrollType = 2
            cell.index = indexPath.row
            cell.subjectsList = subjectsListbucket[indexPath.row].subjects ?? []
            cell.bucket_rule_min = subjectsListbucket[indexPath.row].bucket_rule_min ?? 0
            cell.bucket_rule_max = subjectsListbucket[indexPath.row].bucket_rule_max ?? 0
            if indexPath.row == 0 {
                cell.vtitle.isHidden = false
            }else {
                cell.vtitle.isHidden = true
            }
            cell.delegate = self
            cell.applyCornerRadius()
            cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            cell.tableView.reloadData()
            cell.tableView.layoutIfNeeded()
            cell.tableView_height.constant = cell.tableView.contentSize.height
            //        cell.lslotsClosed.isHidden = true
            
            
            //    cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            //    cell.tableView.reloadData(completion: {
            //        cell.tableView.layoutIfNeeded()
            //        cell.tableView_height.constant = cell.tableView.contentSize.height
            //    })
            
            return cell
        }else {
            
            var subjectsArray = self.subjectsListbucket[indexPath.row].subjects?.first
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupItemTableVC", for: indexPath) as! CourseRegGroupItemTableVC
            cell.tag = 1
            cell.indexPathFromOuter = indexPath
            cell.ltitle.text = GroupName
            cell.lsubTitle.text = subjectsArray?.subjects ?? ""
            cell.faulty =  subjectsArray?.faulty ?? []
            cell.vchooseFaculty.layer.cornerRadius = 10
            cell.vchooseFaculty.layer.borderWidth = 1
            
            cell.vchooseFaculty.layer.cornerRadius = 10
            cell.vchooseFaculty.layer.borderWidth = 1
            if indexPath.row == 0 {
                cell.vtitle.isHidden = false
            }else {
                cell.vtitle.isHidden = true
            }
            cell.bcheck.isHidden = true
            if subjectsArray?.selectedFaculty != "" && subjectsArray?.selectedFaculty != nil{
                cell.tchooseFaculty.text = "\(subjectsArray?.selectedFaculty ?? "" )"
                cell.lseletedSlots.text = "\(subjectsArray?.selectedSlots ?? 0 ) slots"
            }else {
                cell.lseletedSlots.text = ""
                cell.tchooseFaculty.text = ""
            }
            
            cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            cell.tableView.reloadData()
            cell.tableView.layoutIfNeeded()
            
            if subjectsArray?.isexpend == true {
                cell.tableView.isHidden = false
                
                cell.tableView_height.constant = cell.tableView.contentSize.height + 10
                if subjectsArray?.selectedSlots == 0 && subjectsArray?.selectedFaculty != "" && subjectsArray?.selectedFaculty != nil{
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "F44336").cgColor
                    cell.vchooseFaculty.backgroundColor =  UIColor(hex: "FEECEB")
                    cell.lslotsClosed.isHidden = false
                    cell.lseletedSlots.textColor =  UIColor(hex: "F44336")
                    cell.idrpDwn.tintColor = UIColor(hex: "F44336")
                }else {
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "DFE3E8").cgColor
                    cell.lslotsClosed.isHidden = true
                    cell.lseletedSlots.textColor =  UIColor(hex: "1076D4")
                    cell.idrpDwn.tintColor = UIColor(hex: "919EAB")
                    cell.vchooseFaculty.backgroundColor =  .white
                    
                }
                
            }else {
                cell.tableView.isHidden = true
                
                if subjectsArray?.selectedSlots == 0 && subjectsArray?.selectedFaculty != "" && subjectsArray?.selectedFaculty != nil{
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "F44336").cgColor
                    cell.vchooseFaculty.backgroundColor =  UIColor(hex: "FEECEB")
                    cell.lseletedSlots.textColor =  UIColor(hex: "F44336")
                    cell.idrpDwn.tintColor = UIColor(hex: "F44336")
                    cell.lslotsClosed.isHidden = false
                }else {
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "DFE3E8").cgColor
                    cell.lslotsClosed.isHidden = true
                    cell.lseletedSlots.textColor =  UIColor(hex: "1076D4")
                    cell.idrpDwn.tintColor = UIColor(hex: "919EAB")
                    cell.vchooseFaculty.backgroundColor =  .white
                    
                }
            }
            
//            if subjectsArray?.isEntrolled == true {
//                cell.lseletedSlots.text = "Enrolled"
//                cell.lseletedSlots.textColor =  UIColor(hex: "4ECD56")
//                cell.idrpDwn_Width.constant = 0
//            }else{
//                cell.idrpDwn_Width.constant = 25
//            }
            cell.idrpDwn_Width.constant = 25
            cell.onCellTap = { [weak self] selctedIndexPath, facultyName, facultySlots, redis_key, facultyID, sectionID, sectionName, outerIndex in
                
                subjectsArray?.selectedFaculty = facultyName
                subjectsArray?.selectedSlots = facultySlots
                subjectsArray?.selectedRedis_key = redis_key
                
                subjectsArray?.selectedFacultyID = facultyID
                subjectsArray?.selectedSectionId = sectionID
                subjectsArray?.selectedSectionName = sectionName
                
                if facultySlots > 0 {
                    subjectsArray!.isexpend = subjectsArray?.isexpend == true ? false:true
                }
                
                self?.subjectsListbucket[selctedIndexPath.row].subjects = [subjectsArray!]
                
                self?.tableView_height.constant = CGFloat.greatestFiniteMagnitude
                self?.tableView.reloadData()
                self?.tableView.layoutIfNeeded()
                self?.tableView_height.constant = self?.tableView.contentSize.height ?? 0
                
            }
            
            cell.vchooseFacultyOuter.isHidden = false
            
//            if subjectsArray?.isEntrolled == true {
//                cell.vchooseFaculty.alpha = 0.7
//                cell.bchooseFaculty.isUserInteractionEnabled = false
//            }else{
//                cell.vchooseFaculty.alpha = 1.0
//                cell.bchooseFaculty.isUserInteractionEnabled = true
//                cell.bchooseFaculty.addTarget(self, action: #selector(bchooseFaculty), for: .touchUpInside)
//                
//            }
            
            cell.bchooseFaculty.isUserInteractionEnabled = true
            cell.bchooseFaculty.addTarget(self, action: #selector(bchooseFaculty), for: .touchUpInside)
            
            return cell
        }
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
}

struct GroupOfSubjectWithSections {
    var bucketId: String?
    var bucket_rule_min : Int?
    var bucket_rule_max : Int?
    var subjects: [SubjectsList]?
}

struct ChooseFaulty{
    var facultyName: String?
    var facultyID: String?
    var slots: Int?
    var occupiedSlots : Int?
    var bandOccupiedSlots : Int?
    var sectionId : String?
    var sectionName : String?
    var redis_key : String?
    
}

struct SubjectsList{
    var subjects : String?
    var subjectId : String?
    var faulty = [ChooseFaulty]()
    var isexpend:Bool?
    var selectedFaculty:String?
    var selectedSlots:Int?
    var selectedRedis_key : String?
    var isEntrolled : Bool?
    var selectedFacultyID : String?
    var selectedSectionId : String?
    var selectedSectionName : String?
    
    var bucket_available : Int?
    var bucket_id : String?
    var bucket_is_elective : Int?
    var bucket_rule_max : Int?
    var bucket_rule_min : Int?
    var section_selection:String?
    
    var isSelected: Bool? = false
    var isGroupedLinked: Bool? = false
}


struct CRUpdate: Codable {
    let statusCode: Int?
    let canUpdateFirestore: Bool?
    let results: [String: CRUpdateResult]?

    enum CodingKeys: String, CodingKey {
        case statusCode
        case canUpdateFirestore = "can_update_firestore"
        case results
    }
}

// MARK: - Result
struct CRUpdateResult: Codable {
    let canUpdate: Bool?
    let newValue: Int?

    enum CodingKeys: String, CodingKey {
        case canUpdate = "can_update"
        case newValue = "new_value"
    }
}

struct StudentSubject {
    var subjectId: String   // Firestore document ID
    var csmId: String
    var subjectName: String
    var facultyName: String
}

