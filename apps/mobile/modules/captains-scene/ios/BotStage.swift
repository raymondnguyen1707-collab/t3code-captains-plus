import CoreGraphics
import Foundation
import SceneKit

/// One bot as the app describes it. `rows` is the same 14-cell drawing the Mac uses.
struct StageBot: Equatable {
  enum Mood: String { case working, attention, idle, talking }
  var id: String
  var rows: [String]
  var color: SIMD3<Float>
  /// 0 stands in the middle, 1 on the inner ring, 2 on the outer ring.
  var ring: Int
  var unit: CGFloat
  var mood: Mood
}

/// Where a bot stands on screen, in points from the top left corner.
struct StagePlace {
  var x: CGFloat
  var y: CGFloat
  var unit: CGFloat
  /// -1 at the back of its ring, 1 at the front.
  var depth: CGFloat
}

/// Thread bots built from cubes, standing around the one that needs him. Free of UIKit, so it also
/// renders on a Mac for checks.
final class BotStage {
  let scene = SCNScene()
  let cameraNode = SCNNode()
  /// How far he has turned the rings, in radians.
  var turn: CGFloat = 0
  /// 0 to 1, from the microphone. Moves the rows of a talking bot.
  var voice: CGFloat = 0
  private(set) var bots: [StageBot] = []
  private var size = CGSize(width: 393, height: 480)
  private var nodes: [String: BotNode] = [:]
  private let sun = SCNNode()
  private let sky = SCNNode()

  init() {
    let camera = SCNCamera()
    camera.usesOrthographicProjection = true
    camera.zNear = 1
    camera.zFar = 4000
    cameraNode.camera = camera
    cameraNode.position = SCNVector3(0, 0, 2000)
    scene.rootNode.addChildNode(cameraNode)
    sun.light = SCNLight()
    sun.light?.type = .directional
    scene.rootNode.addChildNode(sun)
    sky.light = SCNLight()
    sky.light?.type = .ambient
    scene.rootNode.addChildNode(sky)
    light(hour: 9.6)
  }

  /// The one light of the app: the sun at this hour, or a cool moon.
  func light(hour: Double) {
    let isNight = hour < 6 || hour >= 18.7
    let along = isNight ? 0.35 : min(1, max(0, (hour - 6) / 12.7))
    let side = Float(along * 2 - 1)
    let low = Float(abs(along * 2 - 1))
    // Light travels from the node along its -z axis.
    sun.eulerAngles = SCNVector3(-0.82 + low * 0.3, side * -0.6, 0)
    sun.light?.intensity = isNight ? 1050 : 1250
    sun.light?.color = isNight ? rgb(0.80, 0.87, 1) : rgb(1, 1 - 0.14 * CGFloat(low), 1 - 0.3 * CGFloat(low))
    sky.light?.intensity = isNight ? 620 : 760
    sky.light?.color = isNight ? rgb(0.72, 0.8, 1) : rgb(0.93, 0.96, 1)
  }

  func resize(_ size: CGSize) {
    guard size.width > 0, size.height > 0 else { return }
    self.size = size
    cameraNode.camera?.orthographicScale = Double(size.height / 2)
  }

  func show(_ next: [StageBot], isNight: Bool) {
    let kept = Set(next.map(\.id))
    for (id, node) in nodes where !kept.contains(id) {
      node.root.removeFromParentNode()
      nodes[id] = nil
    }
    for bot in next {
      let old = bots.first { $0.id == bot.id }
      if let node = nodes[bot.id], old?.rows == bot.rows, old?.color == bot.color,
        (old?.mood == .talking) == (bot.mood == .talking)
      {
        node.shadow.opacity = isNight ? 0.5 : 0.24
        continue
      }
      nodes[bot.id]?.root.removeFromParentNode()
      let node = BotNode(bot)
      node.shadow.opacity = isNight ? 0.5 : 0.24
      nodes[bot.id] = node
      scene.rootNode.addChildNode(node.root)
    }
    bots = next
  }

  func place(_ index: Int) -> StagePlace {
    let bot = bots[index]
    let middle = CGPoint(x: size.width / 2, y: size.height * 0.52)
    if bot.ring == 0 {
      return StagePlace(x: middle.x, y: middle.y + bot.unit * 6, unit: bot.unit, depth: 0.2)
    }
    let peers = bots.indices.filter { bots[$0].ring == bot.ring }
    let part = CGFloat(peers.firstIndex(of: index) ?? 0) / CGFloat(max(1, peers.count))
    let isInner = bot.ring == 1
    let angle = part * 2 * .pi + (isInner ? 0.62 + turn * 1.5 : -0.06 + turn)
    let wide = size.width / 2 - 30
    let radii = isInner
      ? CGSize(width: wide * 0.7, height: size.height * 0.25)
      : CGSize(width: wide, height: size.height * 0.4)
    let depth = sin(angle)
    return StagePlace(
      x: middle.x + cos(angle) * radii.width,
      y: middle.y + depth * radii.height + bot.unit * 4,
      unit: bot.unit * (1 + 0.2 * depth),
      depth: depth
    )
  }

  /// The bot nearest to a touch, if one is close enough.
  func bot(at point: CGPoint) -> (id: String, place: StagePlace)? {
    var best: (id: String, place: StagePlace, distance: CGFloat)?
    for index in bots.indices {
      let place = place(index)
      let distance = hypot(place.x - point.x, place.y - place.unit * 6.5 - point.y)
      if distance < max(30, place.unit * 8), distance < best?.distance ?? .infinity {
        best = (bots[index].id, place, distance)
      }
    }
    return best.map { ($0.id, $0.place) }
  }

  func tick(_ time: TimeInterval) {
    for index in bots.indices {
      let bot = bots[index]
      guard let node = nodes[bot.id] else { continue }
      let place = place(index)
      let phase = time + Double(index) * 1.3
      let hop = bot.mood == .working ? abs(sin(phase * 3)) * Double(place.unit) * 1.1 : 0
      node.root.position = SCNVector3(
        Scalar(place.x - size.width / 2),
        Scalar(size.height / 2 - place.y),
        Scalar((place.y / size.height) * 600)
      )
      node.root.scale = SCNVector3(Scalar(place.unit), Scalar(place.unit), Scalar(place.unit))
      node.body.position.y = Scalar(hop / Double(place.unit))
      node.shadow.scale = SCNVector3(Scalar(1 - hop * 0.012), 1, 1)
      let sway = bot.mood == .attention ? sin(phase * 0.9) * 0.16 - 0.35 : sin(phase * 0.5) * 0.55
      node.turn.eulerAngles.y = Scalar(-sway)
      let blinks = bot.mood == .idle || phase.truncatingRemainder(dividingBy: 3.8) > 3.66
      node.eyes.scale.y = blinks ? 0.22 : 1
      if bot.mood == .talking {
        for (row, part) in node.parts.enumerated() {
          let wave = 0.55 + 0.5 * sin(time * 7 - Double(row) * 0.9)
          part.position.y = Scalar(max(0, wave) * Double(voice) * (row < 9 ? 0.55 : 0.12))
        }
      }
    }
  }
}

#if os(macOS)
  typealias Scalar = CGFloat
#else
  typealias Scalar = Float
#endif

func rgb(_ red: CGFloat, _ green: CGFloat, _ blue: CGFloat, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!, components: [red, green, blue, alpha])!
}

/// A bot stands with its feet at the origin. One cell is one unit.
private final class BotNode {
  let root = SCNNode()
  let turn = SCNNode()
  let body = SCNNode()
  let eyes = SCNNode()
  let shadow = SCNNode()
  private(set) var parts: [SCNNode] = []
  private static let depth: Float = 3.4
  /// He looks a little down on them, so their tops catch the light.
  private static let pitch: Scalar = 0.34

  init(_ bot: StageBot) {
    let skin = SCNMaterial()
    skin.lightingModel = .physicallyBased
    skin.diffuse.contents = rgb(CGFloat(bot.color.x), CGFloat(bot.color.y), CGFloat(bot.color.z))
    skin.roughness.contents = 0.62
    skin.metalness.contents = 0.0
    let cells = bot.rows.map { Array($0) }
    let height = Float(cells.count)
    let isFilled = { (row: Int, column: Int) -> Bool in
      cells.indices.contains(row) && cells[row].indices.contains(column) && cells[row][column] != "."
    }
    // Rows of a talking bot move apart, so each is its own closed piece.
    let isSplit = bot.mood == .talking
    let groups = isSplit ? cells.indices.map { $0...$0 } : [0...(cells.count - 1)]
    for rows in groups {
      let mesh = Mesh()
      for row in rows {
        for column in cells[row].indices where isFilled(row, column) {
          let low = SIMD3<Float>(Float(column) - 7, height - Float(row) - 1, -Self.depth / 2)
          let high = low + SIMD3<Float>(1, 1, Self.depth)
          mesh.box(
            low, high,
            left: !isFilled(row, column - 1), right: !isFilled(row, column + 1),
            top: isSplit || !isFilled(row - 1, column), bottom: isSplit || !isFilled(row + 1, column)
          )
        }
      }
      let part = SCNNode(geometry: mesh.geometry(skin))
      parts.append(part)
      turn.addChildNode(part)
    }
    let ink = SCNMaterial()
    ink.lightingModel = .constant
    ink.diffuse.contents = rgb(0.043, 0.051, 0.067)
    let look = Mesh()
    var eyeRows: [Int] = []
    for row in cells.indices {
      for column in cells[row].indices where cells[row][column] == "o" {
        eyeRows.append(row)
        let low = SIMD3<Float>(Float(column) - 7, height - Float(row) - 1, Self.depth / 2 + 0.04)
        look.front(low, low + SIMD3<Float>(1, 1, 0))
      }
    }
    if let first = eyeRows.min(), let last = eyeRows.max() {
      // Closing the eyes squashes them towards their middle.
      let middle = Scalar(height) - Scalar(first + last + 1) / 2
      let holder = SCNNode(geometry: look.geometry(ink))
      holder.position.y = -middle
      eyes.position.y = middle
      eyes.addChildNode(holder)
      turn.addChildNode(eyes)
    }
    body.addChildNode(turn)
    body.eulerAngles.x = Self.pitch
    root.addChildNode(body)
    // Narrow enough for the smallest box a bot stands in, or its edge would show as a line.
    let plane = SCNPlane(width: 16, height: 6)
    let soft = SCNMaterial()
    soft.lightingModel = .constant
    soft.diffuse.contents = Self.shade
    soft.writesToDepthBuffer = false
    plane.materials = [soft]
    shadow.geometry = plane
    shadow.position = SCNVector3(0.4, -0.5, -9)
    shadow.renderingOrder = -1
    root.addChildNode(shadow)
  }

  private static let shade: CGImage = {
    let side = 128
    let context = CGContext(
      data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    )!
    let gradient = CGGradient(
      colorsSpace: nil,
      colors: [rgb(0, 0, 0, 1), rgb(0, 0, 0, 0.45), rgb(0, 0, 0, 0)] as CFArray,
      locations: [0, 0.5, 1]
    )!
    let middle = CGPoint(x: side / 2, y: side / 2)
    context.drawRadialGradient(
      gradient, startCenter: middle, startRadius: 0, endCenter: middle,
      endRadius: CGFloat(side) / 2, options: []
    )
    return context.makeImage()!
  }()
}

/// Collects flat faces into one geometry, so a bot is one draw call instead of a hundred.
private final class Mesh {
  private var points: [SCNVector3] = []
  private var normals: [SCNVector3] = []
  private var indices: [Int32] = []

  private func face(_ corners: [SIMD3<Float>], _ normal: SIMD3<Float>) {
    let start = Int32(points.count)
    for corner in corners {
      points.append(SCNVector3(Scalar(corner.x), Scalar(corner.y), Scalar(corner.z)))
      normals.append(SCNVector3(Scalar(normal.x), Scalar(normal.y), Scalar(normal.z)))
    }
    indices += [start, start + 1, start + 2, start, start + 2, start + 3]
  }

  func front(_ low: SIMD3<Float>, _ high: SIMD3<Float>) {
    face(
      [[low.x, low.y, high.z], [high.x, low.y, high.z], [high.x, high.y, high.z], [low.x, high.y, high.z]],
      [0, 0, 1])
  }

  /// The back is never seen: bots turn less than a quarter.
  func box(
    _ low: SIMD3<Float>, _ high: SIMD3<Float>, left: Bool, right: Bool, top: Bool, bottom: Bool
  ) {
    front(low, high)
    if right {
      face(
        [[high.x, low.y, high.z], [high.x, low.y, low.z], [high.x, high.y, low.z], [high.x, high.y, high.z]],
        [1, 0, 0])
    }
    if left {
      face(
        [[low.x, low.y, low.z], [low.x, low.y, high.z], [low.x, high.y, high.z], [low.x, high.y, low.z]],
        [-1, 0, 0])
    }
    if top {
      face(
        [[low.x, high.y, high.z], [high.x, high.y, high.z], [high.x, high.y, low.z], [low.x, high.y, low.z]],
        [0, 1, 0])
    }
    if bottom {
      face(
        [[low.x, low.y, low.z], [high.x, low.y, low.z], [high.x, low.y, high.z], [low.x, low.y, high.z]],
        [0, -1, 0])
    }
  }

  func geometry(_ material: SCNMaterial) -> SCNGeometry {
    let geometry = SCNGeometry(
      sources: [SCNGeometrySource(vertices: points), SCNGeometrySource(normals: normals)],
      elements: [SCNGeometryElement(indices: indices, primitiveType: .triangles)]
    )
    geometry.materials = [material]
    return geometry
  }
}
