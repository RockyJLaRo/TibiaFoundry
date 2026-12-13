using TibiaFoundry.Core.FileOps;
using TibiaFoundry.Core.Imaging;

namespace TibiaFoundry.Core.Rcc;

/// <summary>What kind of content a resource holds, judged by its extension.</summary>
public enum RccResourceKind
{
    /// <summary>A raster image (PNG, JPEG, GIF, BMP, WebP): previewed as a thumbnail.</summary>
    Image,
    /// <summary>A vector image (SVG): shown with an image icon, not rendered.</summary>
    Vector,
    Text,
    Font,
    Other,
}

/// <summary>
/// The RCC Editor's list previews: which kind a resource is (for its icon and the type filter) and
/// small thumbnails of raster images, decoded on demand.
/// </summary>
public static class RccThumbnails
{
    /// <summary>Largest side of a thumbnail in pixels: twice the 24-pixel list cell, so it stays sharp on high-DPI screens.</summary>
    public const int DefaultSize = 48;

    private static readonly HashSet<string> RasterImages = [".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp"];
    private static readonly HashSet<string> TextFiles = [".json", ".css", ".txt", ".qml", ".js", ".fnt", ".xml", ".hints", ".ini"];
    private static readonly HashSet<string> Fonts = [".ttf", ".otf", ".woff", ".woff2"];

    public static RccResourceKind KindOf(RccEntry entry) => KindOf(entry.Extension);

    public static RccResourceKind KindOf(string extension)
    {
        string ext = extension.ToLowerInvariant();
        if (RasterImages.Contains(ext)) return RccResourceKind.Image;
        if (ext == ".svg") return RccResourceKind.Vector;
        if (TextFiles.Contains(ext)) return RccResourceKind.Text;
        if (Fonts.Contains(ext)) return RccResourceKind.Font;
        return RccResourceKind.Other;
    }

    /// <summary>
    /// A thumbnail of a raster image resource, at most <paramref name="maxSize"/> pixels on its longer side
    /// (smaller images keep their size). Null for other resources, Zstandard content, content larger than
    /// <paramref name="maxContentBytes"/>, and content that is not a readable image.
    /// </summary>
    public static RgbaImage? Create(RccEntry entry, int maxSize = DefaultSize, long maxContentBytes = long.MaxValue)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(maxSize, 1);
        if (KindOf(entry) != RccResourceKind.Image || !entry.CanReadContent || (entry.Size ?? long.MaxValue) > maxContentBytes) return null;
        try
        {
            byte[] content = entry.GetContent();
            var id = FileSignatures.Identify(content.AsSpan(0, Math.Min(content.Length, FileSignatures.HeaderLength)), entry.Name, content.Length);
            if (id.Format?.Category != "Image" || id.Format == FileSignatures.Svg) return null;
            var image = ImageIO.LoadFromBytes(content);
            var (cropWidth, cropHeight) = CropSize(image.Width, image.Height);
            if (cropWidth != image.Width || cropHeight != image.Height) image = image.Crop(0, 0, cropWidth, cropHeight);
            var (width, height) = FitSize(image.Width, image.Height, maxSize);
            return width == image.Width && height == image.Height ? image : ImageResampler.Resize(image, width, height, ResampleFilter.Bicubic);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidDataException or IOException or NotSupportedException or OutOfMemoryException
                                       or System.Runtime.InteropServices.ExternalException or ImageMagick.MagickException)
        {
            return null;   // damaged or unsupported content: the list shows the kind's icon instead
        }
    }

    /// <summary>
    /// The part of an image a thumbnail shows: all of it, unless one side is more than twice the other. Such images are
    /// mostly strips of icons (premium-icons-32x32.png is a row of 32×32 icons), which scaled whole would be a line
    /// a pixel or two thick; their first square (the first icon) is shown instead.
    /// </summary>
    public static (int Width, int Height) CropSize(int width, int height)
    {
        int shorter = Math.Min(width, height);
        return Math.Max(width, height) > 2 * shorter ? (shorter, shorter) : (width, height);
    }

    /// <summary>The size that fits <paramref name="width"/>×<paramref name="height"/> into a square of <paramref name="maxSize"/>, keeping the aspect ratio and never enlarging.</summary>
    public static (int Width, int Height) FitSize(int width, int height, int maxSize)
    {
        if (width <= maxSize && height <= maxSize) return (width, height);
        double scale = (double)maxSize / Math.Max(width, height);
        return (Math.Clamp((int)Math.Round(width * scale), 1, maxSize), Math.Clamp((int)Math.Round(height * scale), 1, maxSize));
    }
}
