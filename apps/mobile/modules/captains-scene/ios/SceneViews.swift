import SceneKit
import UIKit

/// Runs a scene at the screen's pace while it can be seen, and not at all when it cannot.
class LiveSceneView: UIView {
  let canvas = SCNView()
  private var link: CADisplayLink?

  override init(frame: CGRect) {
    super.init(frame: frame)
    canvas.backgroundColor = .clear
    canvas.isOpaque = false
    canvas.antialiasingMode = .multisampling4X
    addSubview(canvas)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

  override func layoutSubviews() {
    super.layoutSubviews()
    canvas.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    link?.invalidate()
    link = nil
    guard window != nil else { return }
    let link = CADisplayLink(target: Pace(self), selector: #selector(Pace.step))
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  func step(_ time: TimeInterval) {}

  /// A display link keeps its target alive, so it holds the view weakly.
  private final class Pace {
    weak var view: LiveSceneView?
    init(_ view: LiveSceneView) { self.view = view }
    @objc func step(_ link: CADisplayLink) { view?.step(link.timestamp) }
  }
}

final class BotStageView: LiveSceneView {
  let stage = BotStage()
  /// The bot's id, and where it stood, so the next screen can take it over from there.
  var onSelect: ((String, StagePlace) -> Void)?
  private var speed: CGFloat = 0
  private let click = UIImpactFeedbackGenerator(style: .light)

  override init(frame: CGRect) {
    super.init(frame: frame)
    canvas.scene = stage.scene
    canvas.pointOfView = stage.cameraNode
    let pan = UIPanGestureRecognizer(target: self, action: #selector(turn))
    pan.delegate = self
    addGestureRecognizer(pan)
    addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(choose)))
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    stage.resize(bounds.size)
  }

  override func step(_ time: TimeInterval) {
    if abs(speed) > 0.0002 {
      stage.turn += speed
      speed *= 0.95
    }
    stage.tick(UIAccessibility.isReduceMotionEnabled ? 1 : time)
  }

  @objc private func turn(_ pan: UIPanGestureRecognizer) {
    speed = 0
    stage.turn -= pan.translation(in: self).x * 0.011
    pan.setTranslation(.zero, in: self)
    if pan.state == .ended, !UIAccessibility.isReduceMotionEnabled {
      speed = -pan.velocity(in: self).x * 0.011 / 60
    }
  }

  @objc private func choose(_ tap: UITapGestureRecognizer) {
    guard let hit = stage.bot(at: tap.location(in: self)) else { return }
    click.impactOccurred()
    onSelect?(hit.id, hit.place)
  }
}

extension BotStageView: UIGestureRecognizerDelegate {
  /// Sideways turns the ring. Up and down stay with the page, and a lone bot has no ring.
  override func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
    guard let pan = gesture as? UIPanGestureRecognizer else { return true }
    let speed = pan.velocity(in: self)
    return stage.bots.count > 1 && abs(speed.x) > abs(speed.y)
  }
}

final class BrainCloudView: LiveSceneView {
  let brain = BrainCloud()
  var onSelect: ((Int) -> Void)?
  private var isHeld = false
  private var spin: CGFloat = 0
  private let soft = UIImpactFeedbackGenerator(style: .soft)

  override init(frame: CGRect) {
    super.init(frame: frame)
    canvas.scene = brain.scene
    canvas.pointOfView = brain.cameraNode
    addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(turn)))
    addGestureRecognizer(UIPinchGestureRecognizer(target: self, action: #selector(pinch)))
    addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(choose)))
  }

  override func layoutSubviews() {
    let before = canvas.frame.size
    super.layoutSubviews()
    if before != bounds.size { brain.resize(bounds.size) }
  }

  func show(lobe: Int?) {
    guard lobe != brain.lobe else { return }
    spin = 0
    soft.impactOccurred()
    SCNTransaction.begin()
    SCNTransaction.animationDuration = UIAccessibility.isReduceMotionEnabled ? 0 : 0.7
    SCNTransaction.animationTimingFunction = CAMediaTimingFunction(controlPoints: 0.2, 0.9, 0.25, 1)
    if let lobe { brain.fly(to: lobe) } else { brain.rest() }
    SCNTransaction.commit()
  }

  override func step(_ time: TimeInterval) {
    guard !isHeld, !UIAccessibility.isReduceMotionEnabled else { return }
    if abs(spin) > 0.0002 {
      brain.cloud.eulerAngles.y += Float(spin)
      spin *= 0.95
    } else if brain.lobe == nil {
      brain.cloud.eulerAngles.y += 0.0008
    }
  }

  @objc private func turn(_ pan: UIPanGestureRecognizer) {
    isHeld = pan.state == .began || pan.state == .changed
    let moved = pan.translation(in: self)
    pan.setTranslation(.zero, in: self)
    brain.cloud.eulerAngles.y += Float(moved.x) * 0.009
    brain.cloud.eulerAngles.x = min(0.9, max(-0.5, brain.cloud.eulerAngles.x + Float(moved.y) * 0.006))
    spin = pan.state == .ended ? pan.velocity(in: self).x * 0.009 / 60 : 0
  }

  @objc private func pinch(_ pinch: UIPinchGestureRecognizer) {
    let camera = brain.cameraNode
    camera.position.z = min(5.2, max(1.7, camera.position.z / Float(pinch.scale)))
    pinch.scale = 1
  }

  @objc private func choose(_ tap: UITapGestureRecognizer) {
    guard let note = brain.note(at: tap.location(in: self), project: canvas.projectPoint) else { return }
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    onSelect?(note)
  }
}
