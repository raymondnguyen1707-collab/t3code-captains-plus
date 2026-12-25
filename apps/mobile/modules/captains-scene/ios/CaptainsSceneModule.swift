import ExpoModulesCore
import SceneKit
import UIKit

struct BotRecord: Record {
  @Field var id = ""
  @Field var rows: [String] = []
  @Field var color = "#ffffff"
  @Field var ring = 0
  @Field var unit = 4.0
  @Field var mood = "idle"
}

struct BrainRecord: Record {
  /// x, y, z per note, within -1...1.
  @Field var positions: [Double] = []
  @Field var kinds: [Int] = []
  @Field var links: [Int] = []
  @Field var colors: [String] = []
}

public final class CaptainsSceneModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CaptainsScene")

    View(CaptainsBotStageView.self) {
      ViewName("BotStage")
      Events("onSelect")
      Prop("bots") { (view: CaptainsBotStageView, bots: [BotRecord]) in view.bots = bots }
      Prop("hour") { (view: CaptainsBotStageView, hour: Double) in view.hour = hour }
      Prop("voice") { (view: CaptainsBotStageView, voice: Double) in
        view.content.stage.voice = CGFloat(voice)
      }
      OnViewDidUpdateProps { (view: CaptainsBotStageView) in view.apply() }
    }

    View(CaptainsBrainView.self) {
      ViewName("Brain")
      Events("onSelect")
      Prop("brain") { (view: CaptainsBrainView, brain: BrainRecord) in
        view.brain = brain
        view.isStale = true
      }
      Prop("isNight") { (view: CaptainsBrainView, isNight: Bool) in
        view.isStale = view.isStale || view.isNight != isNight
        view.isNight = isNight
      }
      /// -1 shows the whole Brain.
      Prop("lobe") { (view: CaptainsBrainView, lobe: Int) in view.lobe = lobe }
      OnViewDidUpdateProps { (view: CaptainsBrainView) in view.apply() }
    }
  }
}

final class CaptainsBotStageView: ExpoView {
  let onSelect = EventDispatcher()
  let content = BotStageView()
  var bots: [BotRecord] = []
  var hour = 9.6

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addSubview(content)
    content.onSelect = { [weak self] id, place in
      self?.onSelect(["id": id, "x": place.x, "y": place.y, "unit": place.unit])
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    content.frame = bounds
  }

  func apply() {
    content.stage.light(hour: hour)
    content.stage.show(
      bots.map {
        StageBot(
          id: $0.id, rows: $0.rows, color: color($0.color), ring: $0.ring, unit: CGFloat($0.unit),
          mood: StageBot.Mood(rawValue: $0.mood) ?? .idle)
      }, isNight: hour < 6 || hour >= 18.7)
  }
}

final class CaptainsBrainView: ExpoView {
  let onSelect = EventDispatcher()
  let content = BrainCloudView()
  var brain = BrainRecord()
  var isNight = false
  var lobe = -1
  var isStale = false

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addSubview(content)
    content.onSelect = { [weak self] index in self?.onSelect(["index": index]) }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    content.frame = bounds
  }

  func apply() {
    if isStale {
      isStale = false
      content.brain.load(
        positions: brain.positions.map(Float.init), kinds: brain.kinds, links: brain.links,
        colors: brain.colors.map(color), isNight: isNight)
    }
    content.show(lobe: lobe < 0 ? nil : lobe)
  }
}

private func color(_ hex: String) -> SIMD3<Float> {
  let value = Int(hex.dropFirst(), radix: 16) ?? 0xffffff
  return [Float(value >> 16 & 255) / 255, Float(value >> 8 & 255) / 255, Float(value & 255) / 255]
}
