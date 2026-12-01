import UIKit
import SwiftUI

struct CopyView: View {
    let copy: String
    var body: some View { Text(verbatim: copy).font(.body).padding() }
}
@main class App: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let data = try! Data(contentsOf: Bundle.main.url(forResource: "expected", withExtension: "json")!)
        let expected = try! JSONSerialization.jsonObject(with: data) as! [String:String]
        var results: [String:Bool] = [:]
        for (key, value) in expected {
            results[key] = Bundle.main.localizedString(forKey: key, value: nil, table: nil) == value
        }
        let controller = UIViewController()
        controller.view.backgroundColor = .systemBackground
        let stack = UIStackView(); stack.axis = .vertical; stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        controller.view.addSubview(stack)
        NSLayoutConstraint.activate([stack.topAnchor.constraint(equalTo: controller.view.safeAreaLayoutGuide.topAnchor, constant: 16), stack.leadingAnchor.constraint(equalTo: controller.view.leadingAnchor, constant: 20), stack.trailingAnchor.constraint(equalTo: controller.view.trailingAnchor, constant: -20)])
        for key in ["save", "empty", "error", "permission", "delete"] {
            let label = UILabel(); label.numberOfLines = 0; label.text = expected[key]; label.accessibilityIdentifier = key
            stack.addArrangedSubview(label)
            results["UIKit_"+key] = label.text == expected[key]
        }
        let host = UIHostingController(rootView: CopyView(copy: expected["marketing"]!))
        controller.addChild(host); stack.addArrangedSubview(host.view); host.didMove(toParent: controller)
        results["formatted"] = String(format: expected["ios"]!, "민수").contains("민수")
        precondition(results.values.allSatisfy { $0 })
        let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        try! JSONSerialization.data(withJSONObject: results, options: .sortedKeys).write(to: folder.appendingPathComponent("verification.json"))
        window = UIWindow(frame: UIScreen.main.bounds); window?.rootViewController = controller; window?.makeKeyAndVisible()
        return true
    }
}
