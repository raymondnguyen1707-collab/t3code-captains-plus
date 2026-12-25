import CoreGraphics
import Foundation
import SceneKit

/// The Brain as it stands on the Mac: every note a point, every kind its lobe. Free of UIKit, so it
/// also renders on a Mac for checks.
final class BrainCloud {
  let scene = SCNScene()
  let cameraNode = SCNNode()
  /// Turned by his finger.
  let cloud = SCNNode()
  private var points: [SIMD3<Float>] = []
  private var kinds: [Int] = []
  private var lobes: [SCNNode] = []
  private var colors: [SIMD3<Float>] = []
  private var isNight = false
  private var webs: [SCNNode] = []
  private let allLinks = SCNNode()
  private var size = CGSize(width: 393, height: 560)
  private(set) var lobe: Int?
  static let restYaw: Scalar = 1.02
  static let restPitch: Scalar = 0.14

  init() {
    let camera = SCNCamera()
    camera.fieldOfView = 30
    camera.zNear = 0.05
    camera.zFar = 20
    cameraNode.camera = camera
    scene.rootNode.addChildNode(cameraNode)
    scene.rootNode.addChildNode(cloud)
    cloud.addChildNode(allLinks)
    rest()
  }

  func resize(_ size: CGSize) {
    guard size.width > 0, size.height > 0 else { return }
    self.size = size
    // The brain is wider than it is tall: it must fit the width.
    cameraNode.camera?.projectionDirection = .horizontal
    if let lobe { fly(to: lobe) } else { rest() }
  }

  /// `positions` holds x, y, z per note within -1...1; `links` holds pairs of note indexes.
  func load(positions: [Float], kinds: [Int], links: [Int], colors: [SIMD3<Float>], isNight: Bool) {
    lobes.forEach { $0.removeFromParentNode() }
    webs.forEach { $0.removeFromParentNode() }
    let count = min(kinds.count, positions.count / 3)
    points = (0..<count).map { [positions[$0 * 3], positions[$0 * 3 + 1], positions[$0 * 3 + 2]] }
    self.kinds = Array(kinds.prefix(count))
    self.colors = colors
    self.isNight = isNight
    lobes = colors.indices.map { kind in
      let members = (0..<count).filter { self.kinds[$0] == kind }
      let node = SCNNode()
      if !members.isEmpty {
        node.geometry = dots(members, tone(kind, isChosen: false), isNight: isNight)
      }
      cloud.addChildNode(node)
      return node
    }
    let pairs = stride(from: 0, to: links.count - 1, by: 2).compactMap { index -> (Int, Int)? in
      let (from, to) = (links[index], links[index + 1])
      return from < count && to < count ? (from, to) : nil
    }
    let line = isNight ? rgb(0.62, 0.72, 0.9) : rgb(0.102, 0.118, 0.137)
    allLinks.geometry = lines(pairs, line, isNight: isNight)
    webs = colors.indices.map { kind in
      let node = SCNNode(
        geometry: lines(pairs.filter { self.kinds[$0.0] == kind && self.kinds[$0.1] == kind },
          tone(kind, isChosen: true), isNight: isNight))
      node.opacity = 0
      cloud.addChildNode(node)
      return node
    }
    // What is far fades into the page, which gives the cloud its volume.
    scene.fogColor = isNight ? rgb(0.047, 0.059, 0.075) : rgb(0.925, 0.933, 0.941)
    scene.fogStartDistance = 3.5
    scene.fogEndDistance = 6
    if let lobe { fly(to: lobe) } else { rest() }
  }

  func rest() {
    lobe = nil
    cloud.eulerAngles = SCNVector3(Self.restPitch, Self.restYaw, 0)
    cameraNode.position = SCNVector3(0.02, -0.08, 4.25)
    for (index, node) in lobes.enumerated() {
      node.opacity = 1
      node.geometry?.firstMaterial?.diffuse.contents = tone(index, isChosen: false)
    }
    webs.forEach { $0.opacity = 0 }
    allLinks.opacity = 0.14
  }

  /// Turns a lobe to the camera and moves in on it. Wrap in an SCNTransaction to animate.
  func fly(to kind: Int) {
    let members = points.indices.filter { kinds[$0] == kind && points[$0].x <= 0 }
    guard !members.isEmpty, lobes.indices.contains(kind) else { return }
    lobe = kind
    let middle = members.reduce(SIMD3<Float>.zero) { $0 + points[$1] } / Float(members.count)
    cloud.eulerAngles = SCNVector3(Self.restPitch, Scalar(atan2(-middle.x, middle.z)), 0)
    cameraNode.position = SCNVector3(0, Scalar(middle.y * 0.8), 3.1)
    for (index, node) in lobes.enumerated() {
      node.opacity = index == kind ? 1 : isNight ? 0.07 : 0.2
      node.geometry?.firstMaterial?.diffuse.contents = tone(index, isChosen: index == kind)
    }
    for (index, node) in webs.enumerated() { node.opacity = index == kind ? 0.5 : 0 }
    allLinks.opacity = 0
  }

  /// The note nearest to a touch, on the side that faces him.
  func note(at point: CGPoint, project: (SCNVector3) -> SCNVector3) -> Int? {
    var best: (index: Int, score: CGFloat)?
    for index in points.indices where lobe == nil || kinds[index] == lobe {
      let point3 = points[index]
      let world = cloud.convertPosition(
        SCNVector3(Scalar(point3.x), Scalar(point3.y), Scalar(point3.z)), to: nil)
      guard world.z > -0.1 else { continue }
      let screen = project(world)
      let distance = hypot(CGFloat(screen.x) - point.x, CGFloat(screen.y) - point.y)
      if distance < 26, distance < best?.score ?? .infinity { best = (index, distance) }
    }
    return best?.index
  }

  private static let ink: SIMD3<Float> = [0.102, 0.118, 0.137]

  /// By day the notes are ink with a breath of their colour, by night they glow.
  private func tone(_ kind: Int, isChosen: Bool) -> CGColor {
    let color = isNight || isChosen ? colors[kind] : Self.ink + (colors[kind] - Self.ink) * 0.45
    return rgb(CGFloat(color.x), CGFloat(color.y), CGFloat(color.z))
  }

  private func vector(_ index: Int) -> SCNVector3 {
    SCNVector3(Scalar(points[index].x), Scalar(points[index].y), Scalar(points[index].z))
  }

  private func paint(_ color: CGColor, isNight: Bool) -> SCNMaterial {
    let material = SCNMaterial()
    material.lightingModel = .constant
    material.diffuse.contents = color
    material.blendMode = isNight ? .add : .alpha
    material.writesToDepthBuffer = false
    material.readsFromDepthBuffer = false
    return material
  }

  private func dots(_ members: [Int], _ color: CGColor, isNight: Bool) -> SCNGeometry {
    let element = SCNGeometryElement(indices: members.indices.map { Int32($0) }, primitiveType: .point)
    element.pointSize = 0.021
    element.minimumPointScreenSpaceRadius = 0.7
    element.maximumPointScreenSpaceRadius = 7
    let geometry = SCNGeometry(sources: [SCNGeometrySource(vertices: members.map(vector))], elements: [element])
    geometry.materials = [paint(color, isNight: isNight)]
    return geometry
  }

  private func lines(_ pairs: [(Int, Int)], _ color: CGColor, isNight: Bool) -> SCNGeometry? {
    guard !pairs.isEmpty else { return nil }
    let vertices = pairs.flatMap { [vector($0.0), vector($0.1)] }
    let geometry = SCNGeometry(
      sources: [SCNGeometrySource(vertices: vertices)],
      elements: [SCNGeometryElement(indices: vertices.indices.map { Int32($0) }, primitiveType: .line)])
    geometry.materials = [paint(color, isNight: isNight)]
    return geometry
  }
}
