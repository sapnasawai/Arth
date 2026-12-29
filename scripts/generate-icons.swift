// Renders Arth's app icon PNGs with CoreGraphics (macOS only, no dependencies).
// Run from the repo root:  swift scripts/generate-icons.swift
// The design mirrors the Pocket arc on Home: a 270° track, a progress arc and a
// marigold dot where today's pocket currently stands. Android 8+ uses the
// vector adaptive icon in res/drawable instead; these PNGs cover iOS, the Play
// listing and Android 7 launchers.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let jade = CGColor(srgbRed: 0x0B / 255, green: 0x6E / 255, blue: 0x4F / 255, alpha: 1)
let paper = CGColor(srgbRed: 0xF3 / 255, green: 0xF6 / 255, blue: 0xF4 / 255, alpha: 1)
let track = CGColor(srgbRed: 0xF3 / 255, green: 0xF6 / 255, blue: 0xF4 / 255, alpha: 0.28)
let marigold = CGColor(srgbRed: 0xFF / 255, green: 0xB5 / 255, blue: 0x47 / 255, alpha: 1)

enum Shape { case square, circle, none }

/// `scale` shrinks the artwork inside the canvas (legacy Android icons keep a margin).
func render(size: Int, shape: Shape, artScale: CGFloat = 1, inset: CGFloat = 0) -> CGImage {
  let s = CGFloat(size)
  let ctx = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  // CoreGraphics' origin is bottom-left; flip so angles read like the app's SVG.
  ctx.translateBy(x: 0, y: s)
  ctx.scaleBy(x: 1, y: -1)

  let bg = CGRect(x: inset * s, y: inset * s, width: s * (1 - 2 * inset), height: s * (1 - 2 * inset))
  ctx.setFillColor(jade)
  switch shape {
  case .square: ctx.fill(bg)
  case .circle: ctx.fillEllipse(in: bg)
  case .none: break  // transparent, for the iOS launch screen
  }

  let u = s * artScale
  let centre = CGPoint(x: s / 2, y: s * 0.545)
  let radius = u * 0.25
  let stroke = u * 0.085
  let start = CGFloat.pi * 0.75  // 135°, bottom-left
  let sweep = CGFloat.pi * 1.5  // 270°
  let progress: CGFloat = 0.65

  ctx.setLineCap(.round)
  ctx.setLineWidth(stroke)
  ctx.setStrokeColor(track)
  ctx.addArc(center: centre, radius: radius, startAngle: start, endAngle: start + sweep, clockwise: false)
  ctx.strokePath()

  let end = start + sweep * progress
  ctx.setStrokeColor(paper)
  ctx.addArc(center: centre, radius: radius, startAngle: start, endAngle: end, clockwise: false)
  ctx.strokePath()

  let dot = u * 0.062
  let p = CGPoint(x: centre.x + radius * cos(end), y: centre.y + radius * sin(end))
  ctx.setFillColor(marigold)
  ctx.fillEllipse(in: CGRect(x: p.x - dot, y: p.y - dot, width: dot * 2, height: dot * 2))
  return ctx.makeImage()!
}

func write(_ image: CGImage, to path: String) {
  let url = URL(fileURLWithPath: path)
  try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, image, nil)
  guard CGImageDestinationFinalize(dest) else { fatalError("could not write \(path)") }
  print("wrote \(path)")
}

// iOS: one 1024 px universal icon (Xcode 14+), opaque, square; iOS applies the mask.
write(render(size: 1024, shape: .square), to: "ios/Arth/Images.xcassets/AppIcon.appiconset/AppIcon-1024.png")
// Play listing icon: 512 px, square (Play applies the mask).
write(render(size: 512, shape: .square), to: "docs/release/play-icon-512.png")
// Android 7 legacy launcher icons.
let densities: [(String, Int)] = [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]
for (d, px) in densities {
  let base = "android/app/src/main/res/mipmap-\(d)"
  write(render(size: px, shape: .square, artScale: 0.84, inset: 0.08), to: "\(base)/ic_launcher.png")
  write(render(size: px, shape: .circle, artScale: 0.84, inset: 0.04), to: "\(base)/ic_launcher_round.png")
}
// iOS launch screen artwork: the arc alone on transparent, 120 pt.
let launch = "ios/Arth/Images.xcassets/LaunchArc.imageset"
for scale in [1, 2, 3] {
  write(render(size: 120 * scale, shape: .none), to: "\(launch)/LaunchArc@\(scale)x.png")
}
