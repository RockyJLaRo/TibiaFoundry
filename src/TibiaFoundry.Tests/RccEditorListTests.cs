using TibiaFoundry.App.Services;
using TibiaFoundry.App.ViewModels;
using TibiaFoundry.Core.Imaging;
using TibiaFoundry.Core.Rcc;
using TibiaFoundry.Core.Settings;

namespace TibiaFoundry.Tests;

/// <summary>The RCC Editor's resource list: the preview column (kind icons and thumbnails) and sorting by column.</summary>
public class RccEditorListTests
{
    private static RgbaImage Filled(int width, int height, uint color)
    {
        var image = new RgbaImage(width, height);
        image.Clear(color);
        return image;
    }

    private static RccEntry Entry(RccArchive archive, string path, byte[] content) => archive.Add(path, content, RccCompressionChoice.Never);

    // ---------------------------------------------------------------- preview mapping

    [Theory]
    [InlineData(".png", RccResourceKind.Image)]
    [InlineData(".PNG", RccResourceKind.Image)]
    [InlineData(".jpg", RccResourceKind.Image)]
    [InlineData(".jpeg", RccResourceKind.Image)]
    [InlineData(".gif", RccResourceKind.Image)]
    [InlineData(".bmp", RccResourceKind.Image)]
    [InlineData(".webp", RccResourceKind.Image)]
    [InlineData(".svg", RccResourceKind.Vector)]
    [InlineData(".json", RccResourceKind.Text)]
    [InlineData(".qml", RccResourceKind.Text)]
    [InlineData(".fnt", RccResourceKind.Text)]
    [InlineData(".hints", RccResourceKind.Text)]
    [InlineData(".ttf", RccResourceKind.Font)]
    [InlineData(".otf", RccResourceKind.Font)]
    [InlineData(".dat", RccResourceKind.Other)]
    [InlineData("", RccResourceKind.Other)]
    public void ResourceKindsFollowTheExtension(string extension, RccResourceKind kind) => Assert.Equal(kind, RccThumbnails.KindOf(extension));

    [Fact]
    public void EveryKindHasItsOwnIconAndVectorImagesShareTheImageIcon()
    {
        Assert.Equal(RccEntryItem.GlyphFor(RccResourceKind.Image), RccEntryItem.GlyphFor(RccResourceKind.Vector));
        string[] glyphs = [RccEntryItem.GlyphFor(RccResourceKind.Image), RccEntryItem.GlyphFor(RccResourceKind.Text), RccEntryItem.GlyphFor(RccResourceKind.Font), RccEntryItem.GlyphFor(RccResourceKind.Other)];
        Assert.Equal(glyphs.Length, glyphs.Distinct().Count());
        Assert.All(glyphs, g => Assert.Single(g));

        var archive = RccArchive.Create(3);
        Assert.Equal(RccEntryItem.GlyphFor(RccResourceKind.Text), new RccEntryItem(Entry(archive, "/a/b.json", "{}"u8.ToArray())).KindGlyph);
        Assert.Equal(RccResourceKind.Image, new RccEntryItem(Entry(archive, "/a/c.png", [])).Kind);
    }

    [Theory]
    [InlineData(10, 10, 48, 10, 10)]       // small images keep their size
    [InlineData(48, 48, 48, 48, 48)]
    [InlineData(200, 100, 48, 48, 24)]     // wide
    [InlineData(100, 400, 48, 12, 48)]     // tall
    [InlineData(1000, 1, 48, 48, 1)]       // never 0 pixels
    public void ThumbnailsFitTheCellKeepingTheAspectRatio(int width, int height, int max, int expectedWidth, int expectedHeight) =>
        Assert.Equal((expectedWidth, expectedHeight), RccThumbnails.FitSize(width, height, max));

    [Theory]
    [InlineData(64, 32, 64, 32)]           // up to 2:1 the whole image is shown
    [InlineData(1920, 1080, 1920, 1080)]
    [InlineData(32, 64, 32, 64)]
    [InlineData(320, 32, 32, 32)]          // a row of ten 32×32 icons: the first icon
    [InlineData(20, 200, 20, 20)]          // a column of icons
    [InlineData(1, 1, 1, 1)]
    public void IconStripsShowTheirFirstSquare(int width, int height, int expectedWidth, int expectedHeight) =>
        Assert.Equal((expectedWidth, expectedHeight), RccThumbnails.CropSize(width, height));

    [Fact]
    public void ImageResourcesGetAThumbnailAndOthersDoNot()
    {
        var archive = RccArchive.Create(3);
        byte[] png = ImageIO.EncodePng(Filled(12, 9, 0xFF3366CC));
        byte[] large = ImageIO.EncodePng(Filled(300, 150, 0xFF00FF00));

        var small = RccThumbnails.Create(Entry(archive, "/icons/small.png", png));
        Assert.NotNull(small);
        Assert.Equal((12, 9), (small.Width, small.Height));

        var scaled = RccThumbnails.Create(Entry(archive, "/backgrounds/large.png", large));
        Assert.NotNull(scaled);
        Assert.Equal((RccThumbnails.DefaultSize, RccThumbnails.DefaultSize / 2), (scaled.Width, scaled.Height));

        // A strip of icons shows its first icon at full size, not the whole strip squeezed into a line.
        var strip = new RgbaImage(32 * 5, 32);
        strip.Clear(0xFF0000FF);
        for (int y = 0; y < 32; y++) for (int x = 0; x < 32; x++) strip.Pixels[y * strip.Width + x] = 0xFFFF0000;
        var first = RccThumbnails.Create(Entry(archive, "/premium/premium-icons-32x32.png", ImageIO.EncodePng(strip)));
        Assert.NotNull(first);
        Assert.Equal((32, 32), (first.Width, first.Height));
        Assert.All(first.Pixels, p => Assert.Equal(0xFFFF0000u, p));

        // Compressed content is decompressed first.
        var zlib = archive.Add("/icons/zlib.png", png, RccCompressionChoice.Always);
        Assert.Equal(RccCompression.Zlib, zlib.Compression);
        Assert.NotNull(RccThumbnails.Create(zlib));

        Assert.Null(RccThumbnails.Create(Entry(archive, "/text/readme.txt", "hello"u8.ToArray())));                         // not an image
        Assert.Null(RccThumbnails.Create(Entry(archive, "/text/hidden.txt", png)));                                         // judged by extension: no decoding
        Assert.Null(RccThumbnails.Create(Entry(archive, "/icons/vector.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>"u8.ToArray())));
        Assert.Null(RccThumbnails.Create(Entry(archive, "/icons/broken.png", [0x89, (byte)'P', (byte)'N', (byte)'G', 1, 2, 3])));  // damaged: no exception
        Assert.Null(RccThumbnails.Create(Entry(archive, "/icons/empty.png", [])));
        Assert.Null(RccThumbnails.Create(Entry(archive, "/backgrounds/limit.png", large), maxContentBytes: large.Length - 1));  // above the preview size limit
    }

    [Fact]
    public async Task ThumbnailsAreMadeOnlyWhenARowAsksAndAgainAfterTheContentChanges()
    {
        var archive = RccArchive.Create(3);
        var image = Entry(archive, "/icons/a.png", ImageIO.EncodePng(Filled(4, 4, 0xFFFFFFFF)));
        var text = Entry(archive, "/text/a.txt", "a"u8.ToArray());
        int calls = 0;
        RgbaImage? Loader(RccEntry e)
        {
            Interlocked.Increment(ref calls);
            return null;   // no bitmap: this test is about when the loader runs
        }

        var item = new RccEntryItem(image, Loader);
        var textItem = new RccEntryItem(text, Loader);
        Assert.Equal(0, calls);                       // nothing is decoded for rows that were never shown

        Assert.Null(textItem.Thumbnail);              // not an image: no loading at all
        Assert.Null(item.Thumbnail);                  // shown: loading starts in the background
        await WaitFor(() => Volatile.Read(ref calls) == 1);
        _ = item.Thumbnail;
        item.Refresh();                               // nothing changed: no new thumbnail
        _ = item.Thumbnail;
        await Task.Delay(100, TestContext.Current.CancellationToken);
        Assert.Equal(1, Volatile.Read(ref calls));

        archive.Replace(image, ImageIO.EncodePng(Filled(6, 6, 0xFF000000)), RccCompressionChoice.Never);
        item.Refresh();
        _ = item.Thumbnail;
        await WaitFor(() => Volatile.Read(ref calls) == 2);

        Assert.Null(new RccEntryItem(image).Thumbnail);   // no loader: only the kind icon
    }

    private static async Task WaitFor(Func<bool> condition)
    {
        for (int i = 0; i < 200 && !condition(); i++) await Task.Delay(25, TestContext.Current.CancellationToken);
        Assert.True(condition());
    }

    // ---------------------------------------------------------------- sorting

    private static List<RccEntryItem> SampleItems()
    {
        var archive = RccArchive.Create(3);
        return
        [
            new(Entry(archive, "/b/zeta.png", new byte[9])),
            new(Entry(archive, "/a/Alpha.json", new byte[1000])),
            new(Entry(archive, "/c/beta.txt", new byte[100])),
            new(Entry(archive, "/a/gamma.png", new byte[10])),
            new(Entry(archive, "/c/alpha.png", new byte[2048])),
        ];
    }

    private static string[] Paths(IEnumerable<RccEntryItem> items) => items.Select(i => i.Path).ToArray();

    [Fact]
    public void SortingByNameFolderAndTypeIgnoresCaseAndFallsBackToThePath()
    {
        var items = SampleItems();
        Assert.Equal(["/a/Alpha.json", "/c/alpha.png", "/c/beta.txt", "/a/gamma.png", "/b/zeta.png"], Paths(RccEntrySort.Sort(items, RccSortColumn.Name, false)));
        Assert.Equal(["/a/Alpha.json", "/a/gamma.png", "/b/zeta.png", "/c/alpha.png", "/c/beta.txt"], Paths(RccEntrySort.Sort(items, RccSortColumn.Folder, false)));
        Assert.Equal(["/a/Alpha.json", "/a/gamma.png", "/b/zeta.png", "/c/alpha.png", "/c/beta.txt"], Paths(RccEntrySort.Sort(items, RccSortColumn.Type, false)));
        Assert.Equal(["/a/Alpha.json", "/a/gamma.png", "/b/zeta.png", "/c/alpha.png", "/c/beta.txt"], Paths(RccEntrySort.Sort(items, RccSortColumn.Path, false)));
    }

    [Fact]
    public void SizeSortsByNumberOfBytesNotByText()
    {
        var items = SampleItems();
        var sorted = RccEntrySort.Sort(items, RccSortColumn.Size, false);
        Assert.Equal([9L, 10, 100, 1000, 2048], sorted.Select(i => i.SortSize));
        Assert.Equal(["/b/zeta.png", "/a/gamma.png", "/c/beta.txt", "/a/Alpha.json", "/c/alpha.png"], Paths(sorted));
        // As text, "1000 B" < "100 B" < "10 B" < "2.0 KB" < "9 B" would be a different order.
        Assert.NotEqual(Paths(sorted), Paths(items.OrderBy(i => i.SizeText, StringComparer.Ordinal)));
    }

    [Theory]
    [InlineData(RccSortColumn.Name)]
    [InlineData(RccSortColumn.Folder)]
    [InlineData(RccSortColumn.Type)]
    [InlineData(RccSortColumn.Size)]
    public void DescendingIsTheAscendingOrderReversed(RccSortColumn column)
    {
        var items = SampleItems();
        Assert.Equal(Paths(RccEntrySort.Sort(items, column, false)).Reverse(), Paths(RccEntrySort.Sort(items, column, true)));
    }

    [Fact(Timeout = 120_000)]
    public async Task HeaderClicksSortTheListReverseItAndKeepTheSelectionAndFilter()
    {
        await Sta.Run(async () =>
        {
            string dir = TestData.NewTempDirectory("rcclist");
            var settings = new AppSettings { OutputFolder = Path.Combine(dir, "out"), LoadDataAutomatically = false };
            settings.Normalize();
            using var services = new AppServices(new SettingsStore(Path.Combine(dir, "settings.json")), settings) { Paths = TestData.PathsIn(dir), Dialogs = new FakeDialogs() };
            var archive = RccArchive.Create(3);
            archive.Add("/images/big.png", ImageIO.EncodePng(Filled(64, 64, 0xFF112233)), RccCompressionChoice.Never);
            archive.Add("/images/small.png", ImageIO.EncodePng(Filled(2, 2, 0xFF112233)), RccCompressionChoice.Never);
            archive.Add("/text/notes.txt", new byte[5000], RccCompressionChoice.Never);
            archive.Add("/a.qml", new byte[50], RccCompressionChoice.Never);
            string file = Path.Combine(dir, "resources.rcc");
            File.WriteAllBytes(file, archive.Build());

            var vm = new RccEditorViewModel(services);
            await vm.OpenFileAsync(file);
            Assert.Equal(["/a.qml", "/images/big.png", "/images/small.png", "/text/notes.txt"], Paths(vm.Entries));   // by path until a header is clicked
            Assert.Equal(RccSortColumn.Path, vm.SortColumn);
            Assert.Equal("", vm.NameSortGlyph + vm.FolderSortGlyph + vm.TypeSortGlyph + vm.SizeSortGlyph);

            vm.Selected = vm.Entries.Single(e => e.Name == "small.png");
            vm.SortByCommand.Execute(RccSortColumn.Size);
            Assert.False(vm.SortDescending);
            Assert.Equal(vm.Entries.OrderBy(e => e.SortSize).Select(e => e.Path), Paths(vm.Entries));
            Assert.Equal("/text/notes.txt", vm.Entries[^1].Path);
            Assert.NotEqual("", vm.SizeSortGlyph);
            Assert.Equal("", vm.NameSortGlyph);
            Assert.Equal("small.png", vm.Selected?.Name);      // the selection survives sorting

            string ascending = vm.SizeSortGlyph;
            vm.SortByCommand.Execute(RccSortColumn.Size);       // same header again: reversed
            Assert.True(vm.SortDescending);
            Assert.Equal("/text/notes.txt", vm.Entries[0].Path);
            Assert.NotEqual(ascending, vm.SizeSortGlyph);

            vm.SortByCommand.Execute(RccSortColumn.Name);       // another header: ascending again
            Assert.False(vm.SortDescending);
            Assert.Equal(["a.qml", "big.png", "notes.txt", "small.png"], vm.Entries.Select(e => e.Name));
            Assert.Equal("", vm.SizeSortGlyph);

            vm.TypeFilter = "images";                           // filtering keeps the sort order
            Assert.Equal(["big.png", "small.png"], vm.Entries.Select(e => e.Name));
            vm.SortByCommand.Execute(RccSortColumn.Name);
            Assert.Equal(["small.png", "big.png"], vm.Entries.Select(e => e.Name));
            vm.TypeFilter = "text";
            Assert.Equal(["notes.txt", "a.qml"], vm.Entries.Select(e => e.Name));
        });
    }
}
