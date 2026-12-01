using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;

internal static class AikuSnipEngine
{
    // =========================================================================
    // 1. WIN32 / DWM / GDI / MMCSS / D3D11 / MEDIA FOUNDATION / WASAPI INTEROP
    // =========================================================================
    [StructLayout(LayoutKind.Sequential)]
    internal struct POINT { public int X, Y; }

    [StructLayout(LayoutKind.Sequential)]
    internal struct RECT { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    internal struct CURSORINFO
    {
        public int cbSize;
        public int flags;
        public IntPtr hCursor;
        public POINT ptScreenPos;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct ICONINFO
    {
        public bool fIcon;
        public int xHotspot;
        public int yHotspot;
        public IntPtr hbmMask;
        public IntPtr hbmColor;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct BITMAPINFOHEADER
    {
        public uint biSize;
        public int biWidth;
        public int biHeight;
        public ushort biPlanes;
        public ushort biBitCount;
        public uint biCompression;
        public uint biSizeImage;
        public int biXPelsPerMeter;
        public int biYPelsPerMeter;
        public uint biClrUsed;
        public uint biClrImportant;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct BITMAPINFO
    {
        public BITMAPINFOHEADER bmiHeader;
        public uint bmiColors;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct D3D11_TEXTURE2D_DESC
    {
        public uint Width, Height, MipLevels, ArraySize;
        public uint Format;
        public uint SampleCount, SampleQuality;
        public uint Usage, BindFlags, CPUAccessFlags, MiscFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct D3D11_MAPPED_SUBRESOURCE
    {
        public IntPtr pData;
        public uint RowPitch;
        public uint DepthPitch;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct D3D11_BOX
    {
        public uint left, top, front, right, bottom, back;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct WAVEFORMATEX
    {
        public ushort wFormatTag, nChannels;
        public uint nSamplesPerSec, nAvgBytesPerSec;
        public ushort nBlockAlign, wBitsPerSample, cbSize;
    }

    internal delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] internal static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);
    [DllImport("user32.dll")] internal static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] internal static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] internal static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")] internal static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] internal static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] internal static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] internal static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] internal static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll")] internal static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] internal static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] internal static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);
    [DllImport("user32.dll")] internal static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);
    [DllImport("user32.dll")] internal static extern IntPtr GetDesktopWindow();
    [DllImport("user32.dll")] internal static extern IntPtr GetWindowDC(IntPtr hWnd);
    [DllImport("user32.dll")] internal static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("user32.dll")] internal static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] internal static extern bool GetCursorInfo(ref CURSORINFO pci);
    [DllImport("user32.dll")] internal static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] internal static extern short GetAsyncKeyState(int vKey);
    [DllImport("user32.dll")] internal static extern bool SetWindowDisplayAffinity(IntPtr hWnd, uint dwAffinity);
    [DllImport("user32.dll")] internal static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] internal static extern IntPtr CopyIcon(IntPtr hIcon);
    [DllImport("user32.dll")] internal static extern bool DestroyIcon(IntPtr hIcon);
    [DllImport("user32.dll")] internal static extern bool GetIconInfo(IntPtr hIcon, out ICONINFO piconinfo);
    [DllImport("user32.dll")] internal static extern bool DrawIconEx(IntPtr hdc, int xLeft, int yTop, IntPtr hIcon, int cxWidth, int cyWidth, uint istepIfAniCur, IntPtr hbrFlickerFreeDraw, uint diFlags);

    [DllImport("dwmapi.dll")] internal static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);
    [DllImport("dwmapi.dll")] internal static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);
    [DllImport("dwmapi.dll")] internal static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

    [DllImport("gdi32.dll")] internal static extern IntPtr CreateCompatibleDC(IntPtr hdc);
    [DllImport("gdi32.dll")] internal static extern bool DeleteDC(IntPtr hdc);
    [DllImport("gdi32.dll")] internal static extern IntPtr SelectObject(IntPtr hdc, IntPtr h);
    [DllImport("gdi32.dll")] internal static extern bool DeleteObject(IntPtr ho);
    [DllImport("gdi32.dll")] internal static extern bool BitBlt(IntPtr hdc, int x, int y, int cx, int cy, IntPtr hdcSrc, int x1, int y1, int rop);
    [DllImport("gdi32.dll")] internal static extern IntPtr CreateDIBSection(IntPtr hdc, [In] ref BITMAPINFO pbmi, uint pila, out IntPtr ppvBits, IntPtr hSection, uint dwOffset);

    [DllImport("winmm.dll")] internal static extern uint timeBeginPeriod(uint period);
    [DllImport("winmm.dll")] internal static extern uint timeEndPeriod(uint period);
    [DllImport("avrt.dll", CharSet = CharSet.Unicode)] internal static extern IntPtr AvSetMmThreadCharacteristics(string TaskName, out uint TaskIndex);
    [DllImport("avrt.dll")] internal static extern bool AvRevertMmThreadCharacteristics(IntPtr AvrtHandle);

    [DllImport("d3d11.dll", ExactSpelling = true)]
    internal static extern int D3D11CreateDevice(IntPtr pAdapter, int DriverType, IntPtr Software, uint Flags, IntPtr pFL, uint FLs, uint SDK, out IntPtr ppDev, out int fl, out IntPtr ppCtx);
    [DllImport("d3d11.dll", ExactSpelling = true)]
    internal static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgiDevice, out IntPtr graphicsDevice);

    [ComImport, Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IGraphicsCaptureItemInterop
    {
        int CreateForWindow(IntPtr window, [In] ref Guid iid, out IntPtr result);
        int CreateForMonitor(IntPtr monitor, [In] ref Guid iid, out IntPtr result);
    }

    [ComImport, Guid("A9B3D012-3DF2-4EE3-B8D1-8695F457D3C1"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IDirect3DDxgiInterfaceAccess
    {
        int GetInterface([In] ref Guid iid, out IntPtr p);
    }

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    internal delegate int CreateTexture2DDel(IntPtr thisPtr, ref D3D11_TEXTURE2D_DESC desc, IntPtr init, out IntPtr tex);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    internal delegate void GetDescDel(IntPtr thisPtr, out D3D11_TEXTURE2D_DESC desc);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    internal delegate int MapDel(IntPtr thisPtr, IntPtr res, uint sub, int mapType, uint flags, out D3D11_MAPPED_SUBRESOURCE mapped);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    internal delegate void UnmapDel(IntPtr thisPtr, IntPtr res, uint sub);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    internal delegate void CopySubresourceRegionDel(IntPtr thisPtr, IntPtr dst, uint dstSub, uint dx, uint dy, uint dz, IntPtr src, uint srcSub, ref D3D11_BOX box);

    internal static T GetVtbl<T>(IntPtr comObj, int slot)
    {
        IntPtr vtbl = Marshal.ReadIntPtr(comObj);
        IntPtr fn = Marshal.ReadIntPtr(vtbl, slot * IntPtr.Size);
        return Marshal.GetDelegateForFunctionPointer<T>(fn);
    }

    // Media Foundation Constants & COM
    internal const uint MF_VERSION = 0x00020070;
    internal static readonly Guid MFMediaType_Video = new Guid("73646976-0000-0010-8000-00AA00389B71");
    internal static readonly Guid MFMediaType_Audio = new Guid("73647561-0000-0010-8000-00AA00389B71");
    internal static readonly Guid MFVideoFormat_H264 = new Guid("34363248-0000-0010-8000-00AA00389B71");
    internal static readonly Guid MFVideoFormat_RGB32 = new Guid("00000016-0000-0010-8000-00AA00389B71");
    internal static readonly Guid MFAudioFormat_AAC = new Guid("00001610-0000-0010-8000-00aa00389b71");
    internal static readonly Guid MFAudioFormat_PCM = new Guid("00000001-0000-0010-8000-00aa00389b71");
    internal static readonly Guid MF_MT_MAJOR_TYPE = new Guid("48eba18e-f8c9-4687-bf11-0a74c9f96a8f");
    internal static readonly Guid MF_MT_SUBTYPE = new Guid("f7e34c9a-42e8-4714-b74b-cb29d72c35e5");
    internal static readonly Guid MF_MT_AVG_BITRATE = new Guid("20332624-fb0d-4d9e-bd0d-cbf6786c102e");
    internal static readonly Guid MF_MT_INTERLACE_MODE = new Guid("e2724bb8-e676-4806-b4b2-a8d6efb44ccd");
    internal static readonly Guid MF_MT_FRAME_SIZE = new Guid("1652c33d-d6b2-4012-b834-72030849a37d");
    internal static readonly Guid MF_MT_FRAME_RATE = new Guid("c459a2e8-3d2c-4e44-b132-fee5156c7bb0");
    internal static readonly Guid MF_MT_PIXEL_ASPECT_RATIO = new Guid("c6376a1e-8d0a-4027-be45-6d9a0ad39bb6");
    internal static readonly Guid MF_MT_MPEG2_PROFILE = new Guid("ad76a80b-2d5c-4e0b-b375-64e520137036");
    internal static readonly Guid MF_MT_AUDIO_NUM_CHANNELS = new Guid("37e48bf5-645e-4c5b-89de-ada9e29b696a");
    internal static readonly Guid MF_MT_AUDIO_SAMPLES_PER_SECOND = new Guid("5faeeae7-0290-4c31-9e8a-c534f68d9dba");
    internal static readonly Guid MF_MT_AUDIO_BITS_PER_SAMPLE = new Guid("f2deb57f-40fa-4764-aa33-ed4f2d1ff669");
    internal static readonly Guid MF_MT_AUDIO_AVG_BYTES_PER_SECOND = new Guid("1aab75c8-cfef-451c-ab95-ac034b8e1731");
    internal static readonly Guid MF_MT_AUDIO_BLOCK_ALIGNMENT = new Guid("322de230-9eeb-43bd-ab7a-ff412251541d");
    internal static readonly Guid MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS = new Guid("a634a91c-822b-41b9-a494-4de4643612b0");
    internal static readonly Guid MF_LOW_LATENCY = new Guid("9c27891a-ed7a-40e1-88e8-b22727a024ee");
    internal static readonly Guid MF_SINK_WRITER_DISABLE_THROTTLING = new Guid("08b845d8-2b74-4afe-9d53-be16d2d5ae4f");

    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFStartup(uint version, uint dwFlags);
    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFShutdown();
    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFCreateAttributes(out IMFAttributes ppMFAttributes, uint cInitialSize);
    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFCreateMediaType(out IMFMediaType ppMFType);
    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFCreateMemoryBuffer(uint cbMaxLength, out IMFMediaBuffer ppBuffer);
    [DllImport("mfplat.dll", ExactSpelling = true)] internal static extern int MFCreateSample(out IMFSample ppIMFSample);
    [DllImport("mfreadwrite.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
    internal static extern int MFCreateSinkWriterFromURL(string pwszOutputURL, IntPtr pByteStream, IMFAttributes pAttributes, out IMFSinkWriter ppSinkWriter);

    [ComImport, Guid("2cd2d921-c447-44a7-a13c-4adabfc247e3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFAttributes
    {
        int GetItem([In] ref Guid guidKey, IntPtr pValue);
        int GetItemType([In] ref Guid guidKey, out int pType);
        int CompareItem([In] ref Guid guidKey, IntPtr Value, out bool pbResult);
        int Compare(IMFAttributes pTheirs, int MatchType, out bool pbResult);
        int GetUINT32([In] ref Guid guidKey, out uint punValue);
        int GetUINT64([In] ref Guid guidKey, out ulong punValue);
        int GetDouble([In] ref Guid guidKey, out double pfValue);
        int GetGUID([In] ref Guid guidKey, out Guid pguidValue);
        int GetStringLength([In] ref Guid guidKey, out uint pcchLength);
        int GetString([In] ref Guid guidKey, IntPtr pwszValue, uint cchBufSize, IntPtr pcchLength);
        int GetAllocatedString([In] ref Guid guidKey, IntPtr ppwszValue, out uint pcchLength);
        int GetBlobSize([In] ref Guid guidKey, out uint pcbBlobSize);
        int GetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize, IntPtr pcbBlobSize);
        int GetAllocatedBlob([In] ref Guid guidKey, IntPtr ppBuf, out uint pcbSize);
        int GetUnknown([In] ref Guid guidKey, [In] ref Guid riid, out IntPtr ppv);
        int SetItem([In] ref Guid guidKey, IntPtr Value);
        int DeleteItem([In] ref Guid guidKey);
        int DeleteAllItems();
        int SetUINT32([In] ref Guid guidKey, uint unValue);
        int SetUINT64([In] ref Guid guidKey, ulong unValue);
        int SetDouble([In] ref Guid guidKey, double fValue);
        int SetGUID([In] ref Guid guidKey, [In] ref Guid guidValue);
        int SetString([In] ref Guid guidKey, [MarshalAs(UnmanagedType.LPWStr)] string wszValue);
        int SetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize);
        int SetUnknown([In] ref Guid guidKey, [MarshalAs(UnmanagedType.IUnknown)] object pUnknown);
        int LockStore();
        int UnlockStore();
        int GetCount(out uint pcItems);
        int GetItemByIndex(uint unIndex, out Guid pguidKey, IntPtr pValue);
        int CopyAllItems(IMFAttributes pDest);
    }

    [ComImport, Guid("44ae0fa8-ea31-4109-8d2e-4cae4997c555"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaType
    {
        int GetItem([In] ref Guid guidKey, IntPtr pValue);
        int GetItemType([In] ref Guid guidKey, out int pType);
        int CompareItem([In] ref Guid guidKey, IntPtr Value, out bool pbResult);
        int Compare(IMFAttributes pTheirs, int MatchType, out bool pbResult);
        int GetUINT32([In] ref Guid guidKey, out uint punValue);
        int GetUINT64([In] ref Guid guidKey, out ulong punValue);
        int GetDouble([In] ref Guid guidKey, out double pfValue);
        int GetGUID([In] ref Guid guidKey, out Guid pguidValue);
        int GetStringLength([In] ref Guid guidKey, out uint pcchLength);
        int GetString([In] ref Guid guidKey, IntPtr pwszValue, uint cchBufSize, IntPtr pcchLength);
        int GetAllocatedString([In] ref Guid guidKey, IntPtr ppwszValue, out uint pcchLength);
        int GetBlobSize([In] ref Guid guidKey, out uint pcbBlobSize);
        int GetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize, IntPtr pcbBlobSize);
        int GetAllocatedBlob([In] ref Guid guidKey, IntPtr ppBuf, out uint pcbSize);
        int GetUnknown([In] ref Guid guidKey, [In] ref Guid riid, out IntPtr ppv);
        int SetItem([In] ref Guid guidKey, IntPtr Value);
        int DeleteItem([In] ref Guid guidKey);
        int DeleteAllItems();
        int SetUINT32([In] ref Guid guidKey, uint unValue);
        int SetUINT64([In] ref Guid guidKey, ulong unValue);
        int SetDouble([In] ref Guid guidKey, double fValue);
        int SetGUID([In] ref Guid guidKey, [In] ref Guid guidValue);
        int SetString([In] ref Guid guidKey, [MarshalAs(UnmanagedType.LPWStr)] string wszValue);
        int SetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize);
        int SetUnknown([In] ref Guid guidKey, [MarshalAs(UnmanagedType.IUnknown)] object pUnknown);
        int LockStore();
        int UnlockStore();
        int GetCount(out uint pcItems);
        int GetItemByIndex(uint unIndex, out Guid pguidKey, IntPtr pValue);
        int CopyAllItems(IMFAttributes pDest);
    }

    [ComImport, Guid("045fa593-8799-42b8-bc8d-8968c6453507"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFMediaBuffer
    {
        int Lock(out IntPtr ppbBuffer, out uint pcbMaxLength, out uint pcbCurrentLength);
        int Unlock();
        int GetCurrentLength(out uint pcbCurrentLength);
        int SetCurrentLength(uint cbCurrentLength);
        int GetMaxLength(out uint pcbMaxLength);
    }

    [ComImport, Guid("c40a00f2-b93a-4d80-ae8c-5a1c634f58e4"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFSample
    {
        int GetItem([In] ref Guid guidKey, IntPtr pValue);
        int GetItemType([In] ref Guid guidKey, out int pType);
        int CompareItem([In] ref Guid guidKey, IntPtr Value, out bool pbResult);
        int Compare(IMFAttributes pTheirs, int MatchType, out bool pbResult);
        int GetUINT32([In] ref Guid guidKey, out uint punValue);
        int GetUINT64([In] ref Guid guidKey, out ulong punValue);
        int GetDouble([In] ref Guid guidKey, out double pfValue);
        int GetGUID([In] ref Guid guidKey, out Guid pguidValue);
        int GetStringLength([In] ref Guid guidKey, out uint pcchLength);
        int GetString([In] ref Guid guidKey, IntPtr pwszValue, uint cchBufSize, IntPtr pcchLength);
        int GetAllocatedString([In] ref Guid guidKey, IntPtr ppwszValue, out uint pcchLength);
        int GetBlobSize([In] ref Guid guidKey, out uint pcbBlobSize);
        int GetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize, IntPtr pcbBlobSize);
        int GetAllocatedBlob([In] ref Guid guidKey, IntPtr ppBuf, out uint pcbSize);
        int GetUnknown([In] ref Guid guidKey, [In] ref Guid riid, out IntPtr ppv);
        int SetItem([In] ref Guid guidKey, IntPtr Value);
        int DeleteItem([In] ref Guid guidKey);
        int DeleteAllItems();
        int SetUINT32([In] ref Guid guidKey, uint unValue);
        int SetUINT64([In] ref Guid guidKey, ulong unValue);
        int SetDouble([In] ref Guid guidKey, double fValue);
        int SetGUID([In] ref Guid guidKey, [In] ref Guid guidValue);
        int SetString([In] ref Guid guidKey, [MarshalAs(UnmanagedType.LPWStr)] string wszValue);
        int SetBlob([In] ref Guid guidKey, IntPtr pBuf, uint cbBufSize);
        int SetUnknown([In] ref Guid guidKey, [MarshalAs(UnmanagedType.IUnknown)] object pUnknown);
        int LockStore();
        int UnlockStore();
        int GetCount(out uint pcItems);
        int GetItemByIndex(uint unIndex, out Guid pguidKey, IntPtr pValue);
        int CopyAllItems(IMFAttributes pDest);
        int GetSampleFlags(out uint pdwSampleFlags);
        int SetSampleFlags(uint dwSampleFlags);
        int GetSampleTime(out long phnsSampleTime);
        int SetSampleTime(long hnsSampleTime);
        int GetSampleDuration(out long phnsSampleDuration);
        int SetSampleDuration(long hnsSampleDuration);
        int GetBufferCount(out uint pdwBufferCount);
        int GetBufferByIndex(uint dwIndex, out IMFMediaBuffer ppBuffer);
        int ConvertToContiguousBuffer(out IMFMediaBuffer ppBuffer);
        int AddBuffer(IMFMediaBuffer pBuffer);
        int RemoveBufferByIndex(uint dwIndex);
        int RemoveAllBuffers();
        int GetTotalLength(out uint pcbTotalLength);
        int CopyToBuffer(IMFMediaBuffer pBuffer);
    }

    [ComImport, Guid("3137f1cd-fe5e-4805-a5d8-fb477448cb3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMFSinkWriter
    {
        int AddStream(IMFMediaType pTargetMediaType, out uint pdwStreamIndex);
        int SetInputMediaType(uint dwStreamIndex, IMFMediaType pInputMediaType, IMFAttributes pEncodingParameters);
        int BeginWriting();
        int WriteSample(uint dwStreamIndex, IMFSample pSample);
        int SendStreamTick(uint dwStreamIndex, long llTimestamp);
        int PlaceMarker(uint dwStreamIndex, IntPtr pvContext);
        int NotifyEndOfSegment(uint dwStreamIndex);
        int Flush(uint dwStreamIndex);
        int Finalize_();
    }

    // WASAPI COM
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    internal class MMDeviceEnumeratorComObject { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceEnumerator
    {
        int EnumAudioEndpoints(int dataFlow, uint dwStateMask, out IntPtr ppDevices);
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDevice
    {
        int Activate([In] ref Guid iid, uint dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
    }

    [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioClient
    {
        int Initialize(int ShareMode, uint StreamFlags, long hnsBufferDuration, long hnsPeriodicity, [In] ref WAVEFORMATEX pFormat, IntPtr AudioSessionGuid);
        int GetBufferSize(out uint pNumBufferFrames);
        int GetStreamLatency(out long phnsLatency);
        int GetCurrentPadding(out uint pNumPaddingFrames);
        int IsFormatSupported(int ShareMode, [In] ref WAVEFORMATEX pFormat, out IntPtr ppClosestMatch);
        int GetMixFormat(out IntPtr ppDeviceFormat);
        int GetDevicePeriod(out long phnsDefaultDevicePeriod, out long phnsMinimumDevicePeriod);
        int Start();
        int Stop();
        int Reset();
        int SetEventHandle(IntPtr eventHandle);
        int GetService([In] ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
    }

    [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioCaptureClient
    {
        int GetBuffer(out IntPtr ppData, out uint pNumFramesToRead, out uint pdwFlags, out ulong pu64DevicePosition, out ulong pu64QPCPosition);
        int ReleaseBuffer(uint NumFramesRead);
        int GetNextPacketSize(out uint pNumFramesInNextPacket);
    }

    internal static ulong Pack2U32(uint hi, uint lo) { return ((ulong)hi << 32) | lo; }

    internal static string JsonEscape(string s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        var sb = new StringBuilder(s.Length + 8);
        foreach (char c in s)
        {
            switch (c)
            {
                case '\\': sb.Append("\\\\"); break;
                case '"': sb.Append("\\\""); break;
                case '\r': break;
                case '\n': sb.Append("\\n"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c >= 32) sb.Append(c);
                    break;
            }
        }
        return sb.ToString();
    }

    internal static void EnablePerMonitorDpi()
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); return; } catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    internal static int MakeEven(int val, int minVal, int maxVal)
    {
        int c = Math.Max(minVal, Math.Min(maxVal, val));
        return (c & ~1);
    }

    internal static void DrawWindowsCursorOnDc(IntPtr memDc, int originX, int originY, double scaleX, double scaleY)
    {
        var ci = new CURSORINFO();
        ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
        if (!GetCursorInfo(ref ci) || (ci.flags & 0x00000001) == 0 || ci.hCursor == IntPtr.Zero) return;
        IntPtr hIcon = CopyIcon(ci.hCursor);
        if (hIcon == IntPtr.Zero) return;
        try
        {
            ICONINFO ii;
            int hotX = 0, hotY = 0;
            if (GetIconInfo(hIcon, out ii))
            {
                hotX = ii.xHotspot;
                hotY = ii.yHotspot;
                if (ii.hbmMask != IntPtr.Zero) DeleteObject(ii.hbmMask);
                if (ii.hbmColor != IntPtr.Zero) DeleteObject(ii.hbmColor);
            }
            int drawX = (int)Math.Round((ci.ptScreenPos.X - hotX - originX) * scaleX);
            int drawY = (int)Math.Round((ci.ptScreenPos.Y - hotY - originY) * scaleY);
            DrawIconEx(memDc, drawX, drawY, hIcon, 0, 0, 0, IntPtr.Zero, 0x0003);
        }
        finally
        {
            DestroyIcon(hIcon);
        }
    }

    // =========================================================================
    // 2. WINDOW ENUMERATION FOR SNIPPING TOOL "WINDOW SNIP" MODE
    // =========================================================================
    internal sealed class WinCandidate
    {
        public IntPtr Hwnd;
        public string Title;
        public string ProcessName;
        public Rectangle Bounds;
    }

    internal static List<WinCandidate> EnumVisibleTopWindows()
    {
        var list = new List<WinCandidate>();
        int selfPid = Process.GetCurrentProcess().Id;

        EnumWindows((hwnd, lParam) =>
        {
            if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return true;

            int exStyle = GetWindowLong(hwnd, -20);
            if ((exStyle & 0x00000080) != 0 && GetWindowTextLength(hwnd) == 0) return true; // WS_EX_TOOLWINDOW
            if ((exStyle & 0x00000020) != 0) return true; // WS_EX_TRANSPARENT click-through overlays (e.g. Dynamic Island canvas)

            int cloaked = 0;
            if (DwmGetWindowAttribute(hwnd, 14, out cloaked, sizeof(int)) == 0 && cloaked != 0) return true;

            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == (uint)selfPid) return true;

            int len = GetWindowTextLength(hwnd);
            if (len <= 0) return true;
            var sb = new StringBuilder(Math.Min(260, len + 2));
            GetWindowText(hwnd, sb, sb.Capacity);
            string title = sb.ToString().Trim();
            if (string.IsNullOrEmpty(title) || title == "Program Manager") return true;
            if (title.IndexOf("aiku", StringComparison.OrdinalIgnoreCase) >= 0) return true;

            RECT r;
            if (DwmGetWindowAttribute(hwnd, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0)
            {
                if (!GetWindowRect(hwnd, out r)) return true;
            }
            int w = r.Right - r.Left;
            int h = r.Bottom - r.Top;
            if (w < 80 || h < 60) return true;

            string pName = "";
            try { pName = Process.GetProcessById((int)pid).ProcessName; } catch { }
            if (string.Equals(pName, "TextInputHost", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(pName, "ShellExperienceHost", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            list.Add(new WinCandidate
            {
                Hwnd = hwnd,
                Title = title,
                ProcessName = pName,
                Bounds = new Rectangle(r.Left, r.Top, w, h),
            });
            return true;
        }, IntPtr.Zero);

        return list;
    }

    // =========================================================================
    // 3. PROBE SUBCOMMAND
    // =========================================================================
    private static int RunProbe()
    {
        bool wgcOk = false;
        try { wgcOk = GraphicsCaptureSession.IsSupported(); } catch { wgcOk = false; }

        bool sysAudOk = false, micOk = false;
        try
        {
            var en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
            IMMDevice dev;
            if (en.GetDefaultAudioEndpoint(0, 0, out dev) == 0 && dev != null) sysAudOk = true;
            if (en.GetDefaultAudioEndpoint(1, 0, out dev) == 0 && dev != null) micOk = true;
        }
        catch { }

        bool mfOk = false;
        try
        {
            if (MFStartup(MF_VERSION, 0) == 0)
            {
                mfOk = true;
                MFShutdown();
            }
        }
        catch { }

        Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
            "{{\"ok\":true,\"wgcSupported\":{0},\"mfHardwareReady\":{1},\"systemAudioAvailable\":{2},\"micAvailable\":{3}}}",
            wgcOk ? "true" : "false",
            mfOk ? "true" : "false",
            sysAudOk ? "true" : "false",
            micOk ? "true" : "false"));
        return 0;
    }

    // =========================================================================
    // 4. DIRECT INSTANT SNIP (SCREENSHOT) SUBCOMMAND
    // =========================================================================
    private static Bitmap CaptureDesktopRectBitmap(Rectangle screenRect, bool drawMouse)
    {
        var bmp = new Bitmap(Math.Max(1, screenRect.Width), Math.Max(1, screenRect.Height), PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.CopyFromScreen(screenRect.Left, screenRect.Top, 0, 0, bmp.Size, CopyPixelOperation.SourceCopy);
            if (drawMouse)
            {
                IntPtr hdc = g.GetHdc();
                try { DrawWindowsCursorOnDc(hdc, screenRect.Left, screenRect.Top, 1.0, 1.0); }
                finally { g.ReleaseHdc(hdc); }
            }
        }
        return bmp;
    }

    private static void TryCopyBitmapToClipboard(Bitmap bmp)
    {
        try
        {
            if (Thread.CurrentThread.GetApartmentState() == ApartmentState.STA)
            {
                Clipboard.SetImage(bmp);
                return;
            }
            using (var clone = (Bitmap)bmp.Clone())
            {
                var sta = new Thread(() =>
                {
                    try { Clipboard.SetImage(clone); } catch { }
                });
                sta.SetApartmentState(ApartmentState.STA);
                sta.Start();
                sta.Join(1200);
            }
        }
        catch { }
    }

    private static int RunDirectSnip(Dictionary<string, string> opts)
    {
        EnablePerMonitorDpi();
        string outPath = opts.ContainsKey("out") ? opts["out"] : "";
        if (string.IsNullOrEmpty(outPath)) return 2;

        string mode = opts.ContainsKey("mode") ? opts["mode"] : "fullscreen";
        bool drawMouse = !opts.ContainsKey("cursor") || opts["cursor"] != "0";
        long hwndVal = opts.ContainsKey("hwnd") ? ParseLong(opts["hwnd"], 0) : 0;

        Rectangle virt = SystemInformation.VirtualScreen;
        Rectangle target = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.Bounds : virt;

        if (mode == "window" && hwndVal != 0 && IsWindow(new IntPtr(hwndVal)))
        {
            RECT r;
            IntPtr hw = new IntPtr(hwndVal);
            if (DwmGetWindowAttribute(hw, 9, out r, Marshal.SizeOf(typeof(RECT))) == 0 || GetWindowRect(hw, out r))
            {
                target = Rectangle.Intersect(virt, new Rectangle(r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top));
            }
        }
        else if (mode == "rect" || mode == "region")
        {
            int x = ParseInt(opts, "x", target.X);
            int y = ParseInt(opts, "y", target.Y);
            int w = ParseInt(opts, "w", 1280);
            int h = ParseInt(opts, "h", 720);
            target = Rectangle.Intersect(virt, new Rectangle(x, y, Math.Max(32, w), Math.Max(32, h)));
        }
        else if (opts.ContainsKey("display"))
        {
            int dIdx = ParseInt(opts, "display", 0);
            var screens = Screen.AllScreens;
            if (dIdx >= 0 && dIdx < screens.Length) target = screens[dIdx].Bounds;
        }

        if (target.Width < 8 || target.Height < 8) target = virt;

        Directory.CreateDirectory(Path.GetDirectoryName(outPath) ?? ".");
        using (var bmp = CaptureDesktopRectBitmap(target, drawMouse))
        {
            bmp.Save(outPath, ImageFormat.Png);
            TryCopyBitmapToClipboard(bmp);
        }
        var fi = new FileInfo(outPath);
        Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
            "{{\"ok\":true,\"filePath\":\"{0}\",\"sizeBytes\":{1},\"width\":{2},\"height\":{3},\"copiedToClipboard\":true}}",
            JsonEscape(outPath), fi.Exists ? fi.Length : 0L, target.Width, target.Height));
        return 0;
    }

    // =========================================================================
    // 5. WINDOWS 11 SNIPPING TOOL 4-MODE INTERACTIVE OVERLAY ("pick")
    //    Modes: rect | freeform | window | fullscreen
    // =========================================================================
    private sealed class SnippingOverlayForm : Form
    {
        private readonly Bitmap _brightBmp;
        private readonly Bitmap _dimBmp;
        private readonly Rectangle _virtBounds;
        private readonly List<WinCandidate> _windows;
        private readonly Screen[] _screens;
        private readonly string _kind; // "video" | "snip"
        private readonly string _snipOutPath;

        public string ActiveMode;
        public bool Cancelled = true;
        public Rectangle SelectedScreenRect;
        public IntPtr SelectedHwnd = IntPtr.Zero;
        public string SelectedWindowTitle = "";
        public int SelectedDisplayIndex = 0;
        public string GeneratedMaskPath = "";
        public bool SnipSavedDirectly = false;

        private bool _isDragging;
        private Point _dragStart;
        private Point _dragCur;
        private readonly List<Point> _lassoPoints = new List<Point>(512);
        private WinCandidate _hoveredWindow;
        private int _hoveredMonitorIdx;

        // Top Floating Snipping Bar Geometry
        private Rectangle _barRect;
        private readonly Rectangle[] _modeBtnRects = new Rectangle[4];
        private Rectangle _closeBtnRect;
        private int _hoveredBarBtn = -1;
        private static readonly string[] ModeIds = { "rect", "freeform", "window", "fullscreen" };
        private static readonly string[] ModeLabels = { "Rectangular", "Freeform", "Window", "Fullscreen" };

        public SnippingOverlayForm(
            Bitmap brightBmp,
            Bitmap dimBmp,
            Rectangle virtBounds,
            List<WinCandidate> windows,
            string initialMode,
            string kind,
            string snipOutPath)
        {
            _brightBmp = brightBmp;
            _dimBmp = dimBmp;
            _virtBounds = virtBounds;
            _windows = windows;
            _screens = Screen.AllScreens;
            ActiveMode = NormalizeMode(initialMode);
            _kind = kind == "snip" ? "snip" : "video";
            _snipOutPath = snipOutPath;

            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.Manual;
            Location = new Point(virtBounds.Left, virtBounds.Top);
            Size = new Size(virtBounds.Width, virtBounds.Height);
            TopMost = true;
            ShowInTaskbar = false;
            KeyPreview = true;
            DoubleBuffered = true;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
            Cursor = ActiveMode == "window" || ActiveMode == "fullscreen" ? Cursors.Hand : Cursors.Cross;

            ComputeBarLayout();
            UpdateHoverTargets(new Point(Cursor.Position.X - _virtBounds.Left, Cursor.Position.Y - _virtBounds.Top));
        }

        private static string NormalizeMode(string m)
        {
            if (m == "freeform" || m == "window" || m == "fullscreen") return m;
            return "rect";
        }

        private void ComputeBarLayout()
        {
            Screen primary = Screen.PrimaryScreen ?? (_screens.Length > 0 ? _screens[0] : null);
            Rectangle refScreen = primary != null
                ? new Rectangle(primary.Bounds.Left - _virtBounds.Left, primary.Bounds.Top - _virtBounds.Top, primary.Bounds.Width, primary.Bounds.Height)
                : new Rectangle(0, 0, _virtBounds.Width, _virtBounds.Height);

            int barW = 392;
            int barH = 48;
            int bx = refScreen.Left + (refScreen.Width - barW) / 2;
            int by = refScreen.Top + 22;
            _barRect = new Rectangle(bx, by, barW, barH);

            int xCursor = bx + 8;
            for (int i = 0; i < 4; i++)
            {
                _modeBtnRects[i] = new Rectangle(xCursor, by + 6, 42, 36);
                xCursor += 46;
            }
            _closeBtnRect = new Rectangle(bx + barW - 42, by + 6, 34, 36);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            Activate();
            Focus();
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            base.OnKeyDown(e);
            if (e.KeyCode == Keys.Escape)
            {
                Cancelled = true;
                Close();
                return;
            }
            if (e.KeyCode == Keys.D1) SwitchMode("rect");
            else if (e.KeyCode == Keys.D2) SwitchMode("freeform");
            else if (e.KeyCode == Keys.D3) SwitchMode("window");
            else if (e.KeyCode == Keys.D4) SwitchMode("fullscreen");
            else if (e.KeyCode == Keys.Enter && ActiveMode == "fullscreen")
            {
                CommitFullscreen(_hoveredMonitorIdx);
            }
        }

        private void SwitchMode(string next)
        {
            ActiveMode = next;
            _isDragging = false;
            _lassoPoints.Clear();
            Cursor = (ActiveMode == "window" || ActiveMode == "fullscreen") ? Cursors.Hand : Cursors.Cross;
            Invalidate();
        }

        private void UpdateHoverTargets(Point localPt)
        {
            int prevBtn = _hoveredBarBtn;
            _hoveredBarBtn = -1;
            for (int i = 0; i < 4; i++)
            {
                if (_modeBtnRects[i].Contains(localPt)) { _hoveredBarBtn = i; break; }
            }
            if (_closeBtnRect.Contains(localPt)) _hoveredBarBtn = 99;

            Point screenPt = new Point(localPt.X + _virtBounds.Left, localPt.Y + _virtBounds.Top);

            if (ActiveMode == "window")
            {
                WinCandidate hit = null;
                foreach (var w in _windows)
                {
                    if (w.Bounds.Contains(screenPt))
                    {
                        hit = w;
                        break;
                    }
                }
                if (hit != _hoveredWindow)
                {
                    _hoveredWindow = hit;
                    Invalidate();
                    return;
                }
            }
            else if (ActiveMode == "fullscreen")
            {
                for (int i = 0; i < _screens.Length; i++)
                {
                    if (_screens[i].Bounds.Contains(screenPt))
                    {
                        if (_hoveredMonitorIdx != i)
                        {
                            _hoveredMonitorIdx = i;
                            Invalidate();
                            return;
                        }
                        break;
                    }
                }
            }

            if (prevBtn != _hoveredBarBtn) Invalidate(_barRect);
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (e.Button == MouseButtons.Right)
            {
                Cancelled = true;
                Close();
                return;
            }
            if (e.Button != MouseButtons.Left) return;

            if (_barRect.Contains(e.Location))
            {
                for (int i = 0; i < 4; i++)
                {
                    if (_modeBtnRects[i].Contains(e.Location))
                    {
                        SwitchMode(ModeIds[i]);
                        return;
                    }
                }
                if (_closeBtnRect.Contains(e.Location))
                {
                    Cancelled = true;
                    Close();
                }
                return;
            }

            if (ActiveMode == "fullscreen")
            {
                CommitFullscreen(_hoveredMonitorIdx);
                return;
            }

            if (ActiveMode == "window")
            {
                if (_hoveredWindow != null)
                {
                    CommitWindow(_hoveredWindow);
                }
                return;
            }

            _isDragging = true;
            _dragStart = e.Location;
            _dragCur = e.Location;
            _lassoPoints.Clear();
            if (ActiveMode == "freeform")
            {
                _lassoPoints.Add(e.Location);
            }
            Invalidate();
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            if (_barRect.Contains(e.Location) && !_isDragging)
            {
                Cursor = Cursors.Hand;
                UpdateHoverTargets(e.Location);
                return;
            }

            if (!_isDragging)
            {
                Cursor = (ActiveMode == "window" || ActiveMode == "fullscreen") ? Cursors.Hand : Cursors.Cross;
                UpdateHoverTargets(e.Location);
                if (ActiveMode == "rect") Invalidate();
                return;
            }

            _dragCur = e.Location;
            if (ActiveMode == "freeform")
            {
                Point last = _lassoPoints[_lassoPoints.Count - 1];
                int dx = e.X - last.X, dy = e.Y - last.Y;
                if (dx * dx + dy * dy >= 9)
                {
                    _lassoPoints.Add(e.Location);
                }
            }
            Invalidate();
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            base.OnMouseUp(e);
            if (!_isDragging || e.Button != MouseButtons.Left) return;
            _isDragging = false;

            if (ActiveMode == "rect")
            {
                Rectangle localRect = MakeNormalizedRect(_dragStart, e.Location);
                if (localRect.Width < 32 || localRect.Height < 32)
                {
                    Invalidate();
                    return;
                }
                CommitRect(localRect);
            }
            else if (ActiveMode == "freeform")
            {
                if (_lassoPoints.Count < 6)
                {
                    _lassoPoints.Clear();
                    Invalidate();
                    return;
                }
                CommitFreeform();
            }
        }

        private static Rectangle MakeNormalizedRect(Point a, Point b)
        {
            int x = Math.Min(a.X, b.X);
            int y = Math.Min(a.Y, b.Y);
            return new Rectangle(x, y, Math.Abs(b.X - a.X), Math.Abs(b.Y - a.Y));
        }

        private void CommitFullscreen(int monIdx)
        {
            int idx = (monIdx >= 0 && monIdx < _screens.Length) ? monIdx : 0;
            Rectangle b = _screens.Length > 0 ? _screens[idx].Bounds : _virtBounds;
            SelectedDisplayIndex = idx;
            SelectedScreenRect = b;
            Cancelled = false;

            if (_kind == "snip" && !string.IsNullOrEmpty(_snipOutPath))
            {
                SaveCroppedFromBright(new Rectangle(b.Left - _virtBounds.Left, b.Top - _virtBounds.Top, b.Width, b.Height), null);
            }
            Close();
        }

        private void CommitWindow(WinCandidate win)
        {
            Rectangle clipped = Rectangle.Intersect(_virtBounds, win.Bounds);
            if (clipped.Width < 32 || clipped.Height < 32) return;
            SelectedHwnd = win.Hwnd;
            SelectedWindowTitle = win.Title;
            SelectedScreenRect = new Rectangle(
                clipped.Left,
                clipped.Top,
                MakeEven(clipped.Width, 64, _virtBounds.Width),
                MakeEven(clipped.Height, 64, _virtBounds.Height));
            Cancelled = false;

            if (_kind == "snip" && !string.IsNullOrEmpty(_snipOutPath))
            {
                SaveCroppedFromBright(
                    new Rectangle(clipped.Left - _virtBounds.Left, clipped.Top - _virtBounds.Top, clipped.Width, clipped.Height),
                    null);
            }
            Close();
        }

        private void CommitRect(Rectangle localRect)
        {
            int evenW = MakeEven(localRect.Width, 64, _virtBounds.Width);
            int evenH = MakeEven(localRect.Height, 64, _virtBounds.Height);
            int sx = Math.Max(_virtBounds.Left, Math.Min(_virtBounds.Right - evenW, localRect.Left + _virtBounds.Left));
            int sy = Math.Max(_virtBounds.Top, Math.Min(_virtBounds.Bottom - evenH, localRect.Top + _virtBounds.Top));
            SelectedScreenRect = new Rectangle(sx, sy, evenW, evenH);
            Cancelled = false;

            if (_kind == "snip" && !string.IsNullOrEmpty(_snipOutPath))
            {
                SaveCroppedFromBright(localRect, null);
            }
            Close();
        }

        private void CommitFreeform()
        {
            int minX = int.MaxValue, minY = int.MaxValue, maxX = int.MinValue, maxY = int.MinValue;
            foreach (var p in _lassoPoints)
            {
                if (p.X < minX) minX = p.X;
                if (p.Y < minY) minY = p.Y;
                if (p.X > maxX) maxX = p.X;
                if (p.Y > maxY) maxY = p.Y;
            }
            int rawW = maxX - minX;
            int rawH = maxY - minY;
            if (rawW < 32 || rawH < 32)
            {
                _lassoPoints.Clear();
                Invalidate();
                return;
            }

            int evenW = MakeEven(rawW, 64, _virtBounds.Width);
            int evenH = MakeEven(rawH, 64, _virtBounds.Height);
            int localX = Math.Max(0, Math.Min(_virtBounds.Width - evenW, minX));
            int localY = Math.Max(0, Math.Min(_virtBounds.Height - evenH, minY));

            using (var relPath = new GraphicsPath(FillMode.Winding))
            {
                var shifted = new Point[_lassoPoints.Count];
                for (int i = 0; i < _lassoPoints.Count; i++)
                {
                    shifted[i] = new Point(_lassoPoints[i].X - localX, _lassoPoints[i].Y - localY);
                }
                relPath.AddClosedCurve(shifted, 0.25f);

                if (_kind == "snip" && !string.IsNullOrEmpty(_snipOutPath))
                {
                    SaveCroppedFromBright(new Rectangle(localX, localY, evenW, evenH), relPath);
                }
                else
                {
                    // Generate 8-bit anti-aliased alpha mask (evenW x evenH) for 60 FPS Freeform Video Recording!
                    GeneratedMaskPath = WriteFreeformAlphaMask(evenW, evenH, relPath);
                }
            }

            SelectedScreenRect = new Rectangle(localX + _virtBounds.Left, localY + _virtBounds.Top, evenW, evenH);
            Cancelled = false;
            Close();
        }

        private void SaveCroppedFromBright(Rectangle localRect, GraphicsPath optionalClip)
        {
            Rectangle safe = Rectangle.Intersect(new Rectangle(0, 0, _brightBmp.Width, _brightBmp.Height), localRect);
            if (safe.Width < 4 || safe.Height < 4) return;
            Directory.CreateDirectory(Path.GetDirectoryName(_snipOutPath) ?? ".");
            using (var outBmp = new Bitmap(safe.Width, safe.Height, PixelFormat.Format32bppArgb))
            using (var g = Graphics.FromImage(outBmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                if (optionalClip != null)
                {
                    g.SetClip(optionalClip);
                }
                g.DrawImage(_brightBmp, new Rectangle(0, 0, safe.Width, safe.Height), safe, GraphicsUnit.Pixel);
                outBmp.Save(_snipOutPath, ImageFormat.Png);
                TryCopyBitmapToClipboard(outBmp);
                SnipSavedDirectly = true;
            }
        }

        private static unsafe string WriteFreeformAlphaMask(int w, int h, GraphicsPath relPath)
        {
            string maskFile = Path.Combine(Path.GetTempPath(), "aiku_ffmask_" + Guid.NewGuid().ToString("N").Substring(0, 10) + ".bin");
            using (var maskBmp = new Bitmap(w, h, PixelFormat.Format32bppArgb))
            {
                using (var g = Graphics.FromImage(maskBmp))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.Clear(Color.Black);
                    using (var whiteBrush = new SolidBrush(Color.White))
                    {
                        g.FillPath(whiteBrush, relPath);
                    }
                }
                var data = maskBmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                try
                {
                    byte[] alpha = new byte[w * h];
                    for (int y = 0; y < h; y++)
                    {
                        byte* row = (byte*)data.Scan0 + y * data.Stride;
                        int dstOff = y * w;
                        for (int x = 0; x < w; x++)
                        {
                            // Store blue channel intensity (0 = outside matte, 255 = inside bright)
                            alpha[dstOff + x] = row[x * 4];
                        }
                    }
                    File.WriteAllBytes(maskFile, alpha);
                }
                finally
                {
                    maskBmp.UnlockBits(data);
                }
            }
            return maskFile;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.DrawImageUnscaled(_dimBmp, 0, 0);
            g.SmoothingMode = SmoothingMode.AntiAlias;

            // 1. Render Active Mode Spotlight Cutout
            if (ActiveMode == "rect")
            {
                if (_isDragging)
                {
                    Rectangle r = MakeNormalizedRect(_dragStart, _dragCur);
                    if (r.Width > 2 && r.Height > 2)
                    {
                        g.DrawImage(_brightBmp, r, r, GraphicsUnit.Pixel);
                        DrawSelectionChrome(g, r, string.Format("{0} × {1} px", r.Width, r.Height));
                    }
                }
                else
                {
                    Point mp = PointToClient(Cursor.Position);
                    if (!_barRect.Contains(mp))
                    {
                        using (var crossPen = new Pen(Color.FromArgb(95, 255, 255, 255), 1f))
                        {
                            crossPen.DashStyle = DashStyle.Dot;
                            g.DrawLine(crossPen, mp.X, 0, mp.X, Height);
                            g.DrawLine(crossPen, 0, mp.Y, Width, mp.Y);
                        }
                    }
                }
            }
            else if (ActiveMode == "freeform" && _lassoPoints.Count >= 2)
            {
                using (var path = new GraphicsPath(FillMode.Winding))
                {
                    if (_lassoPoints.Count >= 3)
                    {
                        path.AddClosedCurve(_lassoPoints.ToArray(), 0.25f);
                        var state = g.Save();
                        g.SetClip(path);
                        RectangleF b = path.GetBounds();
                        Rectangle ri = Rectangle.Intersect(
                            new Rectangle(0, 0, Width, Height),
                            new Rectangle((int)b.X - 2, (int)b.Y - 2, (int)b.Width + 4, (int)b.Height + 4));
                        if (ri.Width > 0 && ri.Height > 0)
                        {
                            g.DrawImage(_brightBmp, ri, ri, GraphicsUnit.Pixel);
                        }
                        g.Restore(state);

                        using (var glowPen = new Pen(Color.FromArgb(120, 56, 189, 248), 4f))
                        using (var dashPen = new Pen(Color.White, 2f))
                        {
                            dashPen.DashStyle = DashStyle.Dash;
                            g.DrawPath(glowPen, path);
                            g.DrawPath(dashPen, path);
                        }
                        DrawBadgePill(g, new Point((int)b.Left, Math.Max(8, (int)b.Top - 28)),
                            string.Format("Freeform · {0} × {1} px", (int)b.Width, (int)b.Height));
                    }
                    else
                    {
                        g.DrawLines(Pens.White, _lassoPoints.ToArray());
                    }
                }
            }
            else if (ActiveMode == "window" && _hoveredWindow != null)
            {
                Rectangle wr = new Rectangle(
                    _hoveredWindow.Bounds.Left - _virtBounds.Left,
                    _hoveredWindow.Bounds.Top - _virtBounds.Top,
                    _hoveredWindow.Bounds.Width,
                    _hoveredWindow.Bounds.Height);
                wr = Rectangle.Intersect(new Rectangle(0, 0, Width, Height), wr);
                if (wr.Width > 8 && wr.Height > 8)
                {
                    g.DrawImage(_brightBmp, wr, wr, GraphicsUnit.Pixel);
                    string shortTitle = _hoveredWindow.Title.Length > 42
                        ? _hoveredWindow.Title.Substring(0, 42) + "…"
                        : _hoveredWindow.Title;
                    DrawSelectionChrome(g, wr, string.Format("{0} · {1} × {2}", shortTitle, wr.Width, wr.Height));
                }
            }
            else if (ActiveMode == "fullscreen" && _screens.Length > 0)
            {
                int idx = Math.Max(0, Math.Min(_screens.Length - 1, _hoveredMonitorIdx));
                Rectangle mb = _screens[idx].Bounds;
                Rectangle mr = new Rectangle(mb.Left - _virtBounds.Left, mb.Top - _virtBounds.Top, mb.Width, mb.Height);
                g.DrawImage(_brightBmp, mr, mr, GraphicsUnit.Pixel);
                using (var pen = new Pen(Color.FromArgb(235, 56, 189, 248), 3f))
                {
                    g.DrawRectangle(pen, mr.X + 2, mr.Y + 2, mr.Width - 4, mr.Height - 4);
                }
                DrawBadgePill(g, new Point(mr.X + 20, mr.Y + 22),
                    string.Format("Layar {0} ({1} × {2}) — Klik untuk mulai", idx + 1, mr.Width, mr.Height));
            }

            // 2. Render Windows 11 Snipping Tool Top Floating Toolbar
            DrawSnippingTopBar(g);
        }

        private static void DrawSelectionChrome(Graphics g, Rectangle r, string badgeText)
        {
            using (var outerPen = new Pen(Color.FromArgb(140, 14, 165, 233), 3.5f))
            using (var innerPen = new Pen(Color.White, 1.8f))
            {
                g.DrawRectangle(outerPen, r);
                g.DrawRectangle(innerPen, r);
            }
            // Corner accents
            int cSize = 6;
            using (var cornerBrush = new SolidBrush(Color.White))
            {
                g.FillRectangle(cornerBrush, r.Left - 2, r.Top - 2, cSize, cSize);
                g.FillRectangle(cornerBrush, r.Right - cSize + 2, r.Top - 2, cSize, cSize);
                g.FillRectangle(cornerBrush, r.Left - 2, r.Bottom - cSize + 2, cSize, cSize);
                g.FillRectangle(cornerBrush, r.Right - cSize + 2, r.Bottom - cSize + 2, cSize, cSize);
            }
            Point badgePt = new Point(r.Left, r.Bottom + 8 + 26 < g.VisibleClipBounds.Height ? r.Bottom + 8 : Math.Max(8, r.Top - 30));
            DrawBadgePill(g, badgePt, badgeText);
        }

        private static void DrawBadgePill(Graphics g, Point pt, string text)
        {
            using (var f = new Font("Segoe UI Semibold", 9.5f, FontStyle.Bold))
            {
                SizeF sz = g.MeasureString(text, f);
                Rectangle pill = new Rectangle(pt.X, pt.Y, (int)sz.Width + 16, 24);
                using (var path = CreateRoundedRect(pill, 6))
                using (var bg = new SolidBrush(Color.FromArgb(235, 16, 17, 23)))
                using (var brd = new Pen(Color.FromArgb(80, 255, 255, 255), 1f))
                using (var fg = new SolidBrush(Color.FromArgb(245, 245, 250)))
                {
                    g.FillPath(bg, path);
                    g.DrawPath(brd, path);
                    g.DrawString(text, f, fg, pill.X + 8, pill.Y + 4);
                }
            }
        }

        private void DrawSnippingTopBar(Graphics g)
        {
            using (var barPath = CreateRoundedRect(_barRect, 12))
            using (var barBg = new SolidBrush(Color.FromArgb(244, 24, 25, 32)))
            using (var barBrd = new Pen(Color.FromArgb(55, 255, 255, 255), 1f))
            {
                g.FillPath(barBg, barPath);
                g.DrawPath(barBrd, barPath);
            }

            for (int i = 0; i < 4; i++)
            {
                Rectangle br = _modeBtnRects[i];
                bool active = ActiveMode == ModeIds[i];
                bool hover = _hoveredBarBtn == i;
                if (active || hover)
                {
                    using (var bp = CreateRoundedRect(br, 8))
                    using (var fill = new SolidBrush(active ? Color.FromArgb(55, 56, 189, 248) : Color.FromArgb(30, 255, 255, 255)))
                    {
                        g.FillPath(fill, bp);
                        if (active)
                        {
                            using (var ap = new Pen(Color.FromArgb(210, 56, 189, 248), 1.4f))
                            {
                                g.DrawPath(ap, bp);
                            }
                        }
                    }
                }
                Color ic = active ? Color.FromArgb(125, 211, 252) : Color.FromArgb(228, 228, 235);
                DrawModeGlyph(g, i, br, ic);
            }

            // Divider
            using (var divPen = new Pen(Color.FromArgb(40, 255, 255, 255), 1f))
            {
                int dx = _modeBtnRects[3].Right + 8;
                g.DrawLine(divPen, dx, _barRect.Top + 10, dx, _barRect.Bottom - 10);
            }

            // Kind Tag (REC 60FPS / SNIP) + Active Mode Name
            int activeIdx = Array.IndexOf(ModeIds, ActiveMode);
            string activeLabel = activeIdx >= 0 ? ModeLabels[activeIdx] : "Rectangular";
            int tagX = _modeBtnRects[3].Right + 16;
            using (var dotBrush = new SolidBrush(_kind == "video" ? Color.FromArgb(239, 68, 68) : Color.FromArgb(56, 189, 248)))
            using (var lblFont = new Font("Segoe UI Semibold", 9f, FontStyle.Bold))
            using (var subFont = new Font("Segoe UI", 8f, FontStyle.Regular))
            using (var whiteBrush = new SolidBrush(Color.FromArgb(244, 244, 248)))
            using (var mutedBrush = new SolidBrush(Color.FromArgb(161, 161, 170)))
            {
                g.FillEllipse(dotBrush, tagX, _barRect.Top + 14, 7, 7);
                g.DrawString(_kind == "video" ? "REKAM" : "SNIP", lblFont, whiteBrush, tagX + 11, _barRect.Top + 9);
                g.DrawString(activeLabel, subFont, mutedBrush, tagX + 11, _barRect.Top + 25);
            }

            // Close Button
            if (_hoveredBarBtn == 99)
            {
                using (var cp = CreateRoundedRect(_closeBtnRect, 8))
                using (var cb = new SolidBrush(Color.FromArgb(190, 220, 38, 38)))
                {
                    g.FillPath(cb, cp);
                }
            }
            using (var xPen = new Pen(Color.FromArgb(230, 244, 244, 245), 1.8f))
            {
                int cx = _closeBtnRect.Left + _closeBtnRect.Width / 2;
                int cy = _closeBtnRect.Top + _closeBtnRect.Height / 2;
                g.DrawLine(xPen, cx - 5, cy - 5, cx + 5, cy + 5);
                g.DrawLine(xPen, cx + 5, cy - 5, cx - 5, cy + 5);
            }
        }

        private static void DrawModeGlyph(Graphics g, int idx, Rectangle box, Color color)
        {
            int cx = box.Left + box.Width / 2;
            int cy = box.Top + box.Height / 2;
            using (var solidPen = new Pen(color, 1.6f))
            using (var dashPen = new Pen(color, 1.6f))
            {
                dashPen.DashPattern = new float[] { 3f, 2.2f };
                if (idx == 0)
                {
                    // Rectangular snip icon
                    g.DrawRectangle(dashPen, cx - 10, cy - 7, 18, 13);
                    Point[] arrow = { new Point(cx + 3, cy + 1), new Point(cx + 3, cy + 10), new Point(cx + 6, cy + 7), new Point(cx + 10, cy + 8) };
                    g.DrawPolygon(solidPen, arrow);
                }
                else if (idx == 1)
                {
                    // Freeform lasso icon
                    Point[] pts = {
                        new Point(cx - 8, cy - 5), new Point(cx - 1, cy - 9), new Point(cx + 8, cy - 5),
                        new Point(cx + 9, cy + 3), new Point(cx + 2, cy + 8), new Point(cx - 7, cy + 5)
                    };
                    g.DrawClosedCurve(dashPen, pts, 0.5f, FillMode.Winding);
                }
                else if (idx == 2)
                {
                    // Window snip icon
                    g.DrawRectangle(solidPen, cx - 10, cy - 8, 20, 16);
                    g.DrawLine(solidPen, cx - 10, cy - 3, cx + 10, cy - 3);
                    g.DrawRectangle(dashPen, cx - 7, cy, 14, 6);
                }
                else
                {
                    // Fullscreen snip icon
                    g.DrawRectangle(solidPen, cx - 10, cy - 8, 20, 13);
                    g.DrawRectangle(dashPen, cx - 7, cy - 5, 14, 7);
                    g.DrawLine(solidPen, cx - 4, cy + 8, cx + 4, cy + 8);
                    g.DrawLine(solidPen, cx, cy + 5, cx, cy + 8);
                }
            }
        }

        private static GraphicsPath CreateRoundedRect(Rectangle bounds, int radius)
        {
            int d = radius * 2;
            var path = new GraphicsPath();
            path.AddArc(bounds.Left, bounds.Top, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Top, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.Left, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    private static unsafe Bitmap BuildDimmedBackdrop(Bitmap src)
    {
        int w = src.Width, h = src.Height;
        var dst = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        var sData = src.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        var dData = dst.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        try
        {
            for (int y = 0; y < h; y++)
            {
                byte* sp = (byte*)sData.Scan0 + y * sData.Stride;
                byte* dp = (byte*)dData.Scan0 + y * dData.Stride;
                int rowBytes = w * 4;
                for (int i = 0; i < rowBytes; i += 4)
                {
                    dp[i] = (byte)((sp[i] * 110) >> 8);
                    dp[i + 1] = (byte)((sp[i + 1] * 110) >> 8);
                    dp[i + 2] = (byte)((sp[i + 2] * 115) >> 8);
                    dp[i + 3] = 255;
                }
            }
        }
        finally
        {
            src.UnlockBits(sData);
            dst.UnlockBits(dData);
        }
        return dst;
    }

    private static int RunInteractivePick(Dictionary<string, string> opts)
    {
        int exitCode = 0;
        var sta = new Thread(() =>
        {
            EnablePerMonitorDpi();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string mode = opts.ContainsKey("mode") ? opts["mode"] : "rect";
            string kind = opts.ContainsKey("kind") ? opts["kind"] : "video";
            string snipOut = opts.ContainsKey("out") ? opts["out"] : "";

            var windows = EnumVisibleTopWindows();
            Rectangle virt = SystemInformation.VirtualScreen;

            using (var bright = CaptureDesktopRectBitmap(virt, false))
            using (var dim = BuildDimmedBackdrop(bright))
            using (var form = new SnippingOverlayForm(bright, dim, virt, windows, mode, kind, snipOut))
            {
                Application.Run(form);
                if (form.Cancelled)
                {
                    Console.WriteLine("{\"cancelled\":true}");
                    return;
                }

                long snipBytes = 0;
                if (form.SnipSavedDirectly && !string.IsNullOrEmpty(snipOut) && File.Exists(snipOut))
                {
                    snipBytes = new FileInfo(snipOut).Length;
                }

                Rectangle selRect = form.SelectedScreenRect;
                IntPtr selHwnd = form.SelectedHwnd;

                Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
                    "{{\"cancelled\":false,\"mode\":\"{0}\",\"x\":{1},\"y\":{2},\"width\":{3},\"height\":{4},\"hwnd\":{5},\"windowTitle\":\"{6}\",\"displayIndex\":{7},\"maskPath\":\"{8}\",\"snipSaved\":{9},\"filePath\":\"{10}\",\"sizeBytes\":{11}}}",
                    JsonEscape(form.ActiveMode),
                    selRect.Left,
                    selRect.Top,
                    selRect.Width,
                    selRect.Height,
                    selHwnd.ToInt64(),
                    JsonEscape(form.SelectedWindowTitle),
                    form.SelectedDisplayIndex,
                    JsonEscape(form.GeneratedMaskPath),
                    form.SnipSavedDirectly ? "true" : "false",
                    JsonEscape(snipOut),
                    snipBytes));
            }
        });
        sta.SetApartmentState(ApartmentState.STA);
        sta.Start();
        sta.Join();
        return exitCode;
    }

    // =========================================================================
    // 6. HIGH-FPS WGC D3D11 + HARDWARE IMFSinkWriter + OBS ZOOM-TO-MOUSE ("record")
    // =========================================================================
    private sealed class ZoomToMouseController
    {
        public string Mode; // "off" | "auto" | "hotkey" | "always"
        public double MaxZoom;
        private readonly double _zoomRate;
        private readonly double _panRate;

        private bool _initialized;
        private double _curZoom = 1.0;
        private double _camX;
        private double _camY;
        private double _targetCamX;
        private double _targetCamY;
        private double _prevCursorX;
        private double _prevCursorY;

        private bool _manualLatched;
        private bool _prevAltZDown;
        private bool _prevMiddleDown;
        private bool _prevClickDown;
        private long _autoHoldUntilQpc;
        private long _lastClickQpc;
        private double _lastClickRelX;
        private double _lastClickRelY;

        public ZoomToMouseController(string mode, double maxZoom, string speedPreset)
        {
            string m = (mode ?? "off").Trim().ToLowerInvariant();
            if (m != "auto" && m != "hotkey" && m != "always") m = "off";
            Mode = m;
            MaxZoom = Math.Max(1.2, Math.Min(4.0, maxZoom));

            string sp = (speedPreset ?? "balanced").Trim().ToLowerInvariant();
            if (sp == "slow")
            {
                _zoomRate = 6.2;
                _panRate = 7.5;
            }
            else if (sp == "fast")
            {
                _zoomRate = 15.5;
                _panRate = 18.0;
            }
            else
            {
                _zoomRate = 10.0;
                _panRate = 11.8;
            }
        }

        public bool IsZoomed
        {
            get { return _curZoom > 1.05; }
        }

        public void SetManualLatch(bool? forceState)
        {
            if (Mode == "off")
            {
                if (forceState.HasValue && !forceState.Value) return;
                Mode = "hotkey";
            }
            if (forceState.HasValue) _manualLatched = forceState.Value;
            else _manualLatched = !_manualLatched;
        }

        public void Step(
            double dt,
            long nowQpc,
            Rectangle currentCaptureBounds,
            int srcW,
            int srcH,
            out double viewLeft,
            out double viewTop,
            out double viewW,
            out double viewH,
            out double clickRingRelX,
            out double clickRingRelY,
            out double clickRingProgress)
        {
            clickRingRelX = -1;
            clickRingRelY = -1;
            clickRingProgress = -1;

            if (Mode == "off" || srcW < 64 || srcH < 64)
            {
                viewLeft = 0;
                viewTop = 0;
                viewW = srcW;
                viewH = srcH;
                return;
            }

            dt = Math.Max(0.002, Math.Min(0.1, dt));

            POINT screenPt;
            if (!GetCursorPos(out screenPt))
            {
                screenPt.X = currentCaptureBounds.Left + currentCaptureBounds.Width / 2;
                screenPt.Y = currentCaptureBounds.Top + currentCaptureBounds.Height / 2;
            }

            bool cursorInside =
                screenPt.X >= currentCaptureBounds.Left &&
                screenPt.X <= currentCaptureBounds.Right &&
                screenPt.Y >= currentCaptureBounds.Top &&
                screenPt.Y <= currentCaptureBounds.Bottom;

            double scaleX = currentCaptureBounds.Width > 0 ? (double)srcW / currentCaptureBounds.Width : 1.0;
            double scaleY = currentCaptureBounds.Height > 0 ? (double)srcH / currentCaptureBounds.Height : 1.0;
            double relX = Math.Max(0.0, Math.Min(srcW - 1.0, (screenPt.X - currentCaptureBounds.Left) * scaleX));
            double relY = Math.Max(0.0, Math.Min(srcH - 1.0, (screenPt.Y - currentCaptureBounds.Top) * scaleY));

            if (!_initialized)
            {
                _initialized = true;
                _camX = srcW * 0.5;
                _camY = srcH * 0.5;
                _targetCamX = relX;
                _targetCamY = relY;
                _prevCursorX = relX;
                _prevCursorY = relY;
            }

            // 1. Poll Global Alt+Z Hotkey & Mouse Buttons
            bool altDown = (GetAsyncKeyState(0x12) & 0x8000) != 0;
            bool zDown = (GetAsyncKeyState(0x5A) & 0x8000) != 0;
            bool altZNow = altDown && zDown;
            if (altZNow && !_prevAltZDown)
            {
                _manualLatched = !_manualLatched;
                if (_manualLatched)
                {
                    _targetCamX = relX;
                    _targetCamY = relY;
                }
            }
            _prevAltZDown = altZNow;

            bool middleNow = (GetAsyncKeyState(0x04) & 0x8000) != 0;
            if (Mode == "hotkey" && middleNow && !_prevMiddleDown && cursorInside)
            {
                _manualLatched = !_manualLatched;
                if (_manualLatched)
                {
                    _targetCamX = relX;
                    _targetCamY = relY;
                }
            }
            _prevMiddleDown = middleNow;

            bool lClick = (GetAsyncKeyState(0x01) & 0x8000) != 0;
            bool rClick = (GetAsyncKeyState(0x02) & 0x8000) != 0;
            bool clickNow = lClick || rClick;
            if (clickNow && !_prevClickDown && cursorInside)
            {
                _lastClickQpc = nowQpc;
                _lastClickRelX = relX;
                _lastClickRelY = relY;
                if (Mode == "auto")
                {
                    _autoHoldUntilQpc = nowQpc + (long)(2.6 * Stopwatch.Frequency);
                    _targetCamX = relX;
                    _targetCamY = relY;
                }
            }
            _prevClickDown = clickNow;

            // 2. Smart Auto-Zoom Velocity & Hold Logic
            double moveDist = Math.Sqrt((relX - _prevCursorX) * (relX - _prevCursorX) + (relY - _prevCursorY) * (relY - _prevCursorY));
            double speedPxPerSec = moveDist / dt;
            _prevCursorX = relX;
            _prevCursorY = relY;

            if (Mode == "auto" && nowQpc < _autoHoldUntilQpc)
            {
                if (speedPxPerSec > srcW * 1.65)
                {
                    // Rapid cross-screen mouse fling -> smoothly zoom back out so user sees whole screen!
                    _autoHoldUntilQpc = nowQpc;
                }
                else if (speedPxPerSec > 25.0 && speedPxPerSec < srcW * 0.45 && cursorInside)
                {
                    // Gentle local inspection near clicked UI -> keep holding smoothly
                    long gentleExtend = nowQpc + (long)(1.35 * Stopwatch.Frequency);
                    if (gentleExtend > _autoHoldUntilQpc) _autoHoldUntilQpc = gentleExtend;
                }
            }

            bool wantZoom =
                Mode == "always" ||
                _manualLatched ||
                (Mode == "auto" && nowQpc < _autoHoldUntilQpc);

            double desiredZoom = wantZoom ? MaxZoom : 1.0;

            // 3. OBS Follow Safezone / Deadzone Camera Tracking
            double curViewW = srcW / Math.Max(1.0, _curZoom);
            double curViewH = srcH / Math.Max(1.0, _curZoom);
            double deadHalfW = curViewW * 0.13;
            double deadHalfH = curViewH * 0.13;

            if (wantZoom)
            {
                double dx = relX - _targetCamX;
                double dy = relY - _targetCamY;
                if (Math.Abs(dx) > deadHalfW)
                {
                    _targetCamX = relX - Math.Sign(dx) * deadHalfW;
                }
                if (Math.Abs(dy) > deadHalfH)
                {
                    _targetCamY = relY - Math.Sign(dy) * deadHalfH;
                }
            }
            else
            {
                _targetCamX = srcW * 0.5;
                _targetCamY = srcH * 0.5;
            }

            double alphaZoom = 1.0 - Math.Exp(-_zoomRate * dt);
            double alphaPan = 1.0 - Math.Exp(-_panRate * dt);
            _curZoom += (desiredZoom - _curZoom) * alphaZoom;
            if (_curZoom < 1.001 && desiredZoom == 1.0) _curZoom = 1.0;

            _camX += (_targetCamX - _camX) * alphaPan;
            _camY += (_targetCamY - _camY) * alphaPan;

            viewW = srcW / _curZoom;
            viewH = srcH / _curZoom;
            viewLeft = Math.Max(0.0, Math.Min(srcW - viewW, _camX - viewW * 0.5));
            viewTop = Math.Max(0.0, Math.Min(srcH - viewH, _camY - viewH * 0.5));

            if (_lastClickQpc > 0)
            {
                double ageSec = (double)(nowQpc - _lastClickQpc) / Stopwatch.Frequency;
                if (ageSec >= 0.0 && ageSec <= 0.28)
                {
                    clickRingRelX = _lastClickRelX;
                    clickRingRelY = _lastClickRelY;
                    clickRingProgress = ageSec / 0.28;
                }
            }
        }
    }

    [DataContract]
    internal sealed class StudioSceneSpec
    {
        [DataMember(Name = "id")] public string Id = "";
        [DataMember(Name = "name")] public string Name = "Scene";
        [DataMember(Name = "targetMode")] public string TargetMode = "desktop";
        [DataMember(Name = "displayIndex")] public int DisplayIndex = 0;
        [DataMember(Name = "x")] public int X = 0;
        [DataMember(Name = "y")] public int Y = 0;
        [DataMember(Name = "width")] public int Width = 1280;
        [DataMember(Name = "height")] public int Height = 720;
        [DataMember(Name = "windowTitle")] public string WindowTitle = "";
        [DataMember(Name = "windowHwnd")] public long WindowHwnd = 0;
        [DataMember(Name = "maskPath")] public string MaskPath = "";
        [DataMember(Name = "zoomMode")] public string ZoomMode = "off";
        [DataMember(Name = "zoomScale")] public double ZoomScale = 2.0;
        [DataMember(Name = "zoomSpeed")] public string ZoomSpeed = "balanced";
    }

    private static List<StudioSceneSpec> ParseScenesFromBase64(string b64)
    {
        var fallback = new List<StudioSceneSpec>();
        if (string.IsNullOrEmpty(b64)) return fallback;
        try
        {
            byte[] raw = Convert.FromBase64String(b64.Trim());
            using (var ms = new MemoryStream(raw))
            {
                var ser = new DataContractJsonSerializer(typeof(List<StudioSceneSpec>));
                var list = ser.ReadObject(ms) as List<StudioSceneSpec>;
                if (list != null) return list;
            }
        }
        catch { }
        return fallback;
    }

    private sealed class FloatingStudioPreviewForm : Form
    {
        private const uint WDA_NONE = 0x00000000u;
        private const uint WDA_EXCLUDEFROMCAPTURE = 0x00000011u;

        private readonly bool _isRecordingSession;
        private readonly Action<string> _onSelectScene;
        private readonly Action<bool> _onCaptureVisChanged;
        private readonly Action<string> _onTransportAction;

        private List<StudioSceneSpec> _scenes = new List<StudioSceneSpec>();
        private string _activeSceneId = "";
        private bool _showInRecord;
        private bool _pinTopMost = true;
        private string _statusBadge = "STUDIO PREVIEW · SIAP";
        private bool _isPaused;
        private bool _isZoomActive;
        private int _srcFrameW;
        private int _srcFrameH;

        private Bitmap _frameBmp;
        private readonly object _bmpLock = new object();

        private Point _hoverPt = new Point(-100, -100);
        private string _hoverKey = "";
        private int _lastHeaderH = 46;
        private int _sceneScrollOffset = 0;

        private Rectangle _visToggleRect;
        private Rectangle _pinBtnRect;
        private Rectangle _minBtnRect;
        private Rectangle _maxBtnRect;
        private Rectangle _closeBtnRect;
        private Rectangle _sceneBarBounds;
        private readonly List<KeyValuePair<string, Rectangle>> _scenePillRects = new List<KeyValuePair<string, Rectangle>>();
        private Rectangle _zoomBtnRect;
        private Rectangle _pauseBtnRect;
        private Rectangle _recStopBtnRect;

        public FloatingStudioPreviewForm(
            bool isRecordingSession,
            List<StudioSceneSpec> initialScenes,
            string activeSceneId,
            bool showInRecord,
            Rectangle? initialBounds,
            Action<string> onSelectScene,
            Action<bool> onCaptureVisChanged,
            Action<string> onTransportAction)
        {
            _isRecordingSession = isRecordingSession;
            if (initialScenes != null) _scenes = new List<StudioSceneSpec>(initialScenes);
            _activeSceneId = activeSceneId ?? "";
            _showInRecord = showInRecord;
            _onSelectScene = onSelectScene;
            _onCaptureVisChanged = onCaptureVisChanged;
            _onTransportAction = onTransportAction;

            Text = "aiku Studio Preview";
            FormBorderStyle = FormBorderStyle.None;
            BackColor = Color.FromArgb(9, 9, 13);
            TopMost = true;
            ShowInTaskbar = true;
            DoubleBuffered = true;
            KeyPreview = true;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);

            float dpiScale = 1.0f;
            using (var tmpG = CreateGraphics())
            {
                dpiScale = Math.Max(1.0f, Math.Min(2.25f, tmpG.DpiX / 96.0f));
            }
            MinimumSize = new Size((int)Math.Round(620 * dpiScale), (int)Math.Round(390 * dpiScale));

            Screen primary = Screen.PrimaryScreen ?? (Screen.AllScreens.Length > 0 ? Screen.AllScreens[0] : null);
            Rectangle work = primary != null ? primary.WorkingArea : new Rectangle(80, 80, 1280, 720);
            if (initialBounds.HasValue && initialBounds.Value.Width >= 500 && initialBounds.Value.Height >= 340)
            {
                StartPosition = FormStartPosition.Manual;
                Bounds = initialBounds.Value;
            }
            else
            {
                int targetW = Math.Max((int)Math.Round(760 * dpiScale), (int)(work.Width * 0.50));
                int w = Math.Min((int)(work.Width * 0.68), Math.Max(MinimumSize.Width, targetW));
                int h = Math.Min((int)(work.Height * 0.72), Math.Max(MinimumSize.Height, (int)Math.Round(w * 0.61)));
                StartPosition = FormStartPosition.Manual;
                Location = new Point(
                    Math.Max(work.Left + 16, work.Right - w - (int)Math.Round(28 * dpiScale)),
                    Math.Max(work.Top + 16, work.Bottom - h - (int)Math.Round(28 * dpiScale)));
                Size = new Size(w, h);
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyWin11ChromeAttributes();
            ApplyCaptureAffinity();
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (_pinTopMost && IsHandleCreated)
            {
                try { SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0001u | 0x0002u | 0x0010u | 0x0040u); }
                catch { }
            }
        }

        private void ApplyWin11ChromeAttributes()
        {
            if (!IsHandleCreated) return;
            try
            {
                int dark = 1;
                DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)); // DWMWA_USE_IMMERSIVE_DARK_MODE
            }
            catch { }
            try
            {
                int roundPref = 2; // DWMWCP_ROUND
                DwmSetWindowAttribute(Handle, 33, ref roundPref, sizeof(int)); // DWMWA_WINDOW_CORNER_PREFERENCE
            }
            catch { }
            try
            {
                int borderColorRef = 0x002B2727; // subtle dark charcoal COLORREF (0x00BBGGRR)
                DwmSetWindowAttribute(Handle, 34, ref borderColorRef, sizeof(int)); // DWMWA_BORDER_COLOR
            }
            catch { }
        }

        private void ApplyCaptureAffinity()
        {
            if (IsHandleCreated)
            {
                try { SetWindowDisplayAffinity(Handle, _showInRecord ? WDA_NONE : WDA_EXCLUDEFROMCAPTURE); }
                catch { }
            }
        }

        public void SetShowInRecordExternal(bool show)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action(() => SetShowInRecordExternal(show))); } catch { }
                return;
            }
            _showInRecord = show;
            ApplyCaptureAffinity();
            Invalidate();
        }

        public void UpdateScenesExternal(List<StudioSceneSpec> scenes, string activeId)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action(() => UpdateScenesExternal(scenes, activeId))); } catch { }
                return;
            }
            if (scenes != null) _scenes = new List<StudioSceneSpec>(scenes);
            if (!string.IsNullOrEmpty(activeId)) _activeSceneId = activeId;
            Invalidate();
        }

        public unsafe void PushPreviewFrameBottomUp(byte* bottomUpRgb32, int srcW, int srcH, string statusBadge, bool isPaused, bool isZoomActive)
        {
            if (IsDisposed || bottomUpRgb32 == null || srcW < 16 || srcH < 16) return;

            int pvW = Math.Min(960, srcW);
            int pvH = Math.Max(36, (int)Math.Round((double)srcH * pvW / srcW));

            lock (_bmpLock)
            {
                _srcFrameW = srcW;
                _srcFrameH = srcH;
                if (_frameBmp == null || _frameBmp.Width != pvW || _frameBmp.Height != pvH)
                {
                    if (_frameBmp != null) _frameBmp.Dispose();
                    _frameBmp = new Bitmap(pvW, pvH, PixelFormat.Format32bppRgb);
                }
                var bd = _frameBmp.LockBits(new Rectangle(0, 0, pvW, pvH), ImageLockMode.WriteOnly, PixelFormat.Format32bppRgb);
                try
                {
                    for (int y = 0; y < pvH; y++)
                    {
                        int srcVisualY = (y * srcH) / pvH;
                        int srcBottomY = srcH - 1 - srcVisualY;
                        uint* sRow = (uint*)(bottomUpRgb32 + srcBottomY * srcW * 4);
                        uint* dRow = (uint*)((byte*)bd.Scan0 + y * bd.Stride);
                        if (pvW == srcW)
                        {
                            Buffer.MemoryCopy(sRow, dRow, pvW * 4L, pvW * 4L);
                        }
                        else
                        {
                            for (int x = 0; x < pvW; x++)
                            {
                                dRow[x] = sRow[(x * srcW) / pvW];
                            }
                        }
                    }
                }
                finally
                {
                    _frameBmp.UnlockBits(bd);
                }
            }

            if (IsHandleCreated && !IsDisposed)
            {
                try
                {
                    BeginInvoke(new Action(() =>
                    {
                        if (IsDisposed) return;
                        _statusBadge = statusBadge ?? _statusBadge;
                        _isPaused = isPaused;
                        _isZoomActive = isZoomActive;
                        Invalidate();
                    }));
                }
                catch { }
            }
        }

        private string GetHoverKey(Point pt)
        {
            if (_visToggleRect.Contains(pt)) return "vis";
            if (_pinBtnRect.Contains(pt)) return "pin";
            if (_minBtnRect.Contains(pt)) return "min";
            if (_maxBtnRect.Contains(pt)) return "max";
            if (_closeBtnRect.Contains(pt)) return "close";
            if (_zoomBtnRect.Width > 0 && _zoomBtnRect.Contains(pt)) return "zoom";
            if (_pauseBtnRect.Width > 0 && _pauseBtnRect.Contains(pt)) return "pause";
            if (_recStopBtnRect.Width > 0 && _recStopBtnRect.Contains(pt)) return "recstop";
            for (int i = 0; i < _scenePillRects.Count; i++)
            {
                if (_scenePillRects[i].Value.Contains(pt)) return "sc:" + _scenePillRects[i].Key;
            }
            return "";
        }

        private bool IsInteractiveHit(Point pt)
        {
            return GetHoverKey(pt).Length > 0;
        }

        protected override void WndProc(ref Message m)
        {
            const int WM_NCHITTEST = 0x0084;
            if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
            {
                base.WndProc(ref m);
                int lp = m.LParam.ToInt32();
                Point screenPt = new Point((short)(lp & 0xFFFF), (short)((lp >> 16) & 0xFFFF));
                Point pt = PointToClient(screenPt);
                const int grip = 8;

                bool left = pt.X < grip;
                bool right = pt.X >= Width - grip;
                bool top = pt.Y < grip;
                bool bottom = pt.Y >= Height - grip;

                if (top && left) { m.Result = (IntPtr)13; return; }
                if (top && right) { m.Result = (IntPtr)14; return; }
                if (bottom && left) { m.Result = (IntPtr)16; return; }
                if (bottom && right) { m.Result = (IntPtr)17; return; }
                if (left) { m.Result = (IntPtr)10; return; }
                if (right) { m.Result = (IntPtr)11; return; }
                if (top) { m.Result = (IntPtr)12; return; }
                if (bottom) { m.Result = (IntPtr)15; return; }

                if (pt.Y < _lastHeaderH && !IsInteractiveHit(pt))
                {
                    m.Result = (IntPtr)2; // HTCAPTION (drag window smoothly)
                    return;
                }
                return;
            }
            base.WndProc(ref m);
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            _hoverPt = e.Location;
            string hk = GetHoverKey(_hoverPt);
            Cursor = hk.Length > 0 ? Cursors.Hand : Cursors.Default;
            if (hk != _hoverKey)
            {
                _hoverKey = hk;
                Invalidate();
            }
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            _hoverPt = new Point(-100, -100);
            Cursor = Cursors.Default;
            if (_hoverKey.Length > 0)
            {
                _hoverKey = "";
                Invalidate();
            }
        }

        protected override void OnMouseWheel(MouseEventArgs e)
        {
            base.OnMouseWheel(e);
            if (_sceneBarBounds.Contains(e.Location) || e.Location.Y > Height - 70)
            {
                int step = e.Delta > 0 ? -70 : 70;
                _sceneScrollOffset = Math.Max(0, _sceneScrollOffset + step);
                Invalidate();
            }
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            base.OnKeyDown(e);
            if (e.Alt && e.KeyCode >= Keys.D1 && e.KeyCode <= Keys.D9)
            {
                int idx = (int)(e.KeyCode - Keys.D1);
                if (idx >= 0 && idx < _scenes.Count)
                {
                    _activeSceneId = _scenes[idx].Id;
                    if (_onSelectScene != null) _onSelectScene(_activeSceneId);
                    Invalidate();
                }
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (e.Button != MouseButtons.Left) return;
            Point pt = e.Location;

            if (_visToggleRect.Contains(pt))
            {
                _showInRecord = !_showInRecord;
                ApplyCaptureAffinity();
                if (_onCaptureVisChanged != null) _onCaptureVisChanged(_showInRecord);
                Invalidate();
                return;
            }
            if (_pinBtnRect.Contains(pt))
            {
                _pinTopMost = !_pinTopMost;
                TopMost = _pinTopMost;
                Invalidate();
                return;
            }
            if (_minBtnRect.Contains(pt))
            {
                WindowState = FormWindowState.Minimized;
                return;
            }
            if (_maxBtnRect.Contains(pt))
            {
                WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                Invalidate();
                return;
            }
            if (_closeBtnRect.Contains(pt))
            {
                Close();
                return;
            }

            foreach (var kv in _scenePillRects)
            {
                if (kv.Value.Contains(pt))
                {
                    _activeSceneId = kv.Key;
                    if (_onSelectScene != null) _onSelectScene(kv.Key);
                    Invalidate();
                    return;
                }
            }

            if (_zoomBtnRect.Width > 0 && _zoomBtnRect.Contains(pt))
            {
                if (_onTransportAction != null) _onTransportAction("zoom");
                return;
            }
            if (_pauseBtnRect.Width > 0 && _pauseBtnRect.Contains(pt))
            {
                if (_onTransportAction != null) _onTransportAction("pause");
                return;
            }
            if (_recStopBtnRect.Width > 0 && _recStopBtnRect.Contains(pt))
            {
                if (_onTransportAction != null) _onTransportAction(_isRecordingSession ? "stop" : "start");
            }
        }

        private static GraphicsPath CreateRoundedPath(RectangleF r, float radius)
        {
            var path = new GraphicsPath();
            if (r.Width <= 1f || r.Height <= 1f)
            {
                path.AddRectangle(r);
                return path;
            }
            float d = Math.Min(Math.Min(r.Width, r.Height), Math.Max(2f, radius * 2f));
            path.AddArc(r.X, r.Y, d, d, 180f, 90f);
            path.AddArc(r.Right - d, r.Y, d, d, 270f, 90f);
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0f, 90f);
            path.AddArc(r.X, r.Bottom - d, d, d, 90f, 90f);
            path.CloseFigure();
            return path;
        }

        private static void FillAndStrokeRoundRect(Graphics g, Rectangle r, float radius, Color fill, Color border, float borderWidth)
        {
            if (r.Width <= 1 || r.Height <= 1) return;
            var rf = new RectangleF(r.X + 0.5f, r.Y + 0.5f, r.Width - 1f, r.Height - 1f);
            using (var path = CreateRoundedPath(rf, radius))
            {
                if (fill.A > 0)
                {
                    using (var br = new SolidBrush(fill)) g.FillPath(br, path);
                }
                if (border.A > 0 && borderWidth > 0f)
                {
                    using (var pen = new Pen(border, borderWidth)) g.DrawPath(pen, path);
                }
            }
        }

        private static int MeasureTextPx(IDeviceContext dc, string text, Font font)
        {
            if (string.IsNullOrEmpty(text)) return 0;
            return TextRenderer.MeasureText(dc, text, font, new Size(2400, 120), TextFormatFlags.SingleLine | TextFormatFlags.NoPadding).Width;
        }

        private static void DrawCenteredLabel(IDeviceContext dc, string text, Font font, Rectangle r, Color fg)
        {
            TextRenderer.DrawText(
                dc,
                text,
                font,
                r,
                fg,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis);
        }

        private static void DrawIconEye(Graphics g, RectangleF box, Color color, bool visibleState, float strokeW)
        {
            float cx = box.X + box.Width * 0.5f;
            float cy = box.Y + box.Height * 0.5f;
            float hw = box.Width * 0.46f;
            float hh = box.Height * 0.28f;
            using (var pen = new Pen(color, strokeW) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            {
                using (var p = new GraphicsPath())
                {
                    p.AddBezier(cx - hw, cy, cx - hw * 0.45f, cy - hh * 1.45f, cx + hw * 0.45f, cy - hh * 1.45f, cx + hw, cy);
                    p.AddBezier(cx + hw, cy, cx + hw * 0.45f, cy + hh * 1.45f, cx - hw * 0.45f, cy + hh * 1.45f, cx - hw, cy);
                    g.DrawPath(pen, p);
                }
                float pr = Math.Max(1.4f, box.Height * 0.13f);
                g.DrawEllipse(pen, cx - pr, cy - pr, pr * 2f, pr * 2f);
                if (!visibleState)
                {
                    g.DrawLine(pen, cx - hw * 0.85f, cy + hh * 1.15f, cx + hw * 0.85f, cy - hh * 1.15f);
                }
            }
        }

        private static void DrawIconPin(Graphics g, RectangleF box, Color color, bool pinned, float strokeW)
        {
            float cx = box.X + box.Width * 0.5f;
            float top = box.Y + box.Height * 0.16f;
            float mid = box.Y + box.Height * 0.56f;
            float bot = box.Y + box.Height * 0.86f;
            float hw = box.Width * 0.28f;
            using (var pen = new Pen(color, strokeW) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            {
                g.DrawLine(pen, cx - hw * 0.75f, top, cx + hw * 0.75f, top);
                g.DrawLine(pen, cx - hw * 0.55f, top, cx - hw, mid);
                g.DrawLine(pen, cx + hw * 0.55f, top, cx + hw, mid);
                g.DrawLine(pen, cx - hw * 1.15f, mid, cx + hw * 1.15f, mid);
                g.DrawLine(pen, cx, mid, cx, bot);
                if (pinned)
                {
                    using (var br = new SolidBrush(Color.FromArgb(90, color)))
                    {
                        g.FillPolygon(br, new PointF[]
                        {
                            new PointF(cx - hw * 0.6f, top),
                            new PointF(cx + hw * 0.6f, top),
                            new PointF(cx + hw, mid),
                            new PointF(cx - hw, mid)
                        });
                    }
                }
            }
        }

        private static void DrawIconSearchZoom(Graphics g, RectangleF box, Color color, float strokeW)
        {
            float r = box.Width * 0.27f;
            float cx = box.X + box.Width * 0.43f;
            float cy = box.Y + box.Height * 0.43f;
            using (var pen = new Pen(color, strokeW) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                g.DrawEllipse(pen, cx - r, cy - r, r * 2f, r * 2f);
                g.DrawLine(pen, cx + r * 0.72f, cy + r * 0.72f, box.Right - box.Width * 0.16f, box.Bottom - box.Height * 0.16f);
            }
        }

        private static void DrawAikuWaveLogo(Graphics g, RectangleF box, Color color, float strokeW)
        {
            float cy = box.Y + box.Height * 0.5f;
            float step = box.Width / 5f;
            float x0 = box.X + step * 0.8f;
            float[] heights = new float[] { 0.26f, 0.58f, 0.38f, 0.66f, 0.30f };
            using (var pen = new Pen(color, strokeW) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                for (int i = 0; i < heights.Length; i++)
                {
                    float x = x0 + i * step * 0.85f;
                    float hh = box.Height * heights[i] * 0.5f;
                    g.DrawLine(pen, x, cy - hh, x, cy + hh);
                }
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;

            float s = Math.Max(1.0f, Math.Min(2.25f, g.DpiX / 96.0f));
            int padX = (int)Math.Round(14 * s);
            int headerH = (int)Math.Round(46 * s);
            int dockH = (int)Math.Round(56 * s);
            _lastHeaderH = headerH;

            // 1. Base Window Canvas (#09090D Obsidian)
            using (var canvasBg = new SolidBrush(Color.FromArgb(9, 9, 13)))
            {
                g.FillRectangle(canvasBg, 0, 0, Width, Height);
            }

            // 2. Top Studio Header Bar (#0E0E14)
            using (var hBg = new SolidBrush(Color.FromArgb(14, 14, 20)))
            using (var hLine = new Pen(Color.FromArgb(22, 255, 255, 255), 1f))
            {
                g.FillRectangle(hBg, 0, 0, Width, headerH);
                g.DrawLine(hLine, 0, headerH, Width, headerH);
            }

            using (var brandFont = new Font("Segoe UI Semibold", 13.0f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var chipFont = new Font("Segoe UI Semibold", 11.5f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var badgeFont = new Font("Segoe UI Semibold", 11.0f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var dockFont = new Font("Segoe UI Semibold", 12.0f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var numFont = new Font("Consolas", 10.5f * s, FontStyle.Bold, GraphicsUnit.Pixel))
            {
                // Right-side Header Window Controls & Pills (measured first so left status knows exact max X!)
                int btnH = (int)Math.Round(28 * s);
                int btnY = (headerH - btnH) / 2;
                int winBtnW = (int)Math.Round(30 * s);
                int gap = (int)Math.Round(5 * s);
                int rx = Width - (int)Math.Round(10 * s);

                _closeBtnRect = new Rectangle(rx - winBtnW, btnY, winBtnW, btnH);
                rx -= (winBtnW + (int)Math.Round(3 * s));
                _maxBtnRect = new Rectangle(rx - winBtnW, btnY, winBtnW, btnH);
                rx -= (winBtnW + (int)Math.Round(3 * s));
                _minBtnRect = new Rectangle(rx - winBtnW, btnY, winBtnW, btnH);
                rx -= (winBtnW + (int)Math.Round(10 * s));

                // Pin Button
                string pinLabel = "Pin";
                int pinIconSz = (int)Math.Round(13 * s);
                int pinTextW = MeasureTextPx(g, pinLabel, chipFont);
                int pinW = (int)Math.Round(18 * s) + pinIconSz + pinTextW;
                _pinBtnRect = new Rectangle(rx - pinW, btnY, pinW, btnH);
                rx -= (pinW + gap + (int)Math.Round(2 * s));

                // Capture Visibility Pill ("Tampil di Record" vs "Sembunyi di Record")
                string visLabel = _showInRecord ? "Tampil di Record" : "Sembunyi di Record";
                int visIconSz = (int)Math.Round(14 * s);
                int visTextW = MeasureTextPx(g, visLabel, chipFont);
                int visW = (int)Math.Round(22 * s) + visIconSz + visTextW;
                _visToggleRect = new Rectangle(rx - visW, btnY, visW, btnH);
                int headerRightLimit = _visToggleRect.Left - (int)Math.Round(10 * s);

                // Draw Header Left: aiku Wave Squircle + "aiku Studio" + Status Pill
                int logoSz = (int)Math.Round(26 * s);
                var logoRect = new Rectangle(padX, (headerH - logoSz) / 2, logoSz, logoSz);
                FillAndStrokeRoundRect(g, logoRect, 7f * s, Color.FromArgb(23, 23, 33), Color.FromArgb(32, 255, 255, 255), 1f);
                DrawAikuWaveLogo(g, new RectangleF(logoRect.X + 4 * s, logoRect.Y + 5 * s, logoRect.Width - 8 * s, logoRect.Height - 10 * s), Color.FromArgb(244, 244, 245), 1.6f * s);

                int lx = logoRect.Right + (int)Math.Round(9 * s);
                string brandText = "aiku Studio";
                int brandW = MeasureTextPx(g, brandText, brandFont);
                if (lx + brandW < headerRightLimit)
                {
                    var brandRect = new Rectangle(lx, 0, brandW + 4, headerH);
                    TextRenderer.DrawText(g, brandText, brandFont, brandRect, Color.FromArgb(244, 244, 245),
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding);
                    lx += brandW + (int)Math.Round(10 * s);
                }

                // Live Status Pill (SIAP / REC / JEDA)
                string cleanStatus = _isRecordingSession
                    ? _statusBadge
                    : "SIAP · LIVE";
                int stDotSz = (int)Math.Round(7 * s);
                int stTextW = MeasureTextPx(g, cleanStatus, badgeFont);
                int stPillW = Math.Min(Math.Max(0, headerRightLimit - lx), (int)Math.Round(20 * s) + stDotSz + stTextW);
                if (stPillW >= (int)Math.Round(68 * s))
                {
                    int stPillH = (int)Math.Round(24 * s);
                    var stRect = new Rectangle(lx, (headerH - stPillH) / 2, stPillW, stPillH);
                    Color stBg = _isRecordingSession
                        ? (_isPaused ? Color.FromArgb(38, 245, 158, 11) : Color.FromArgb(42, 239, 68, 68))
                        : Color.FromArgb(24, 56, 189, 248);
                    Color stBorder = _isRecordingSession
                        ? (_isPaused ? Color.FromArgb(95, 245, 158, 11) : Color.FromArgb(110, 239, 68, 68))
                        : Color.FromArgb(65, 56, 189, 248);
                    Color stDot = _isRecordingSession
                        ? (_isPaused ? Color.FromArgb(251, 191, 36) : Color.FromArgb(248, 113, 113))
                        : Color.FromArgb(56, 189, 248);
                    Color stFg = _isRecordingSession
                        ? (_isPaused ? Color.FromArgb(253, 230, 138) : Color.FromArgb(254, 202, 202))
                        : Color.FromArgb(186, 230, 253);

                    FillAndStrokeRoundRect(g, stRect, stPillH * 0.5f, stBg, stBorder, 1f);
                    using (var db = new SolidBrush(stDot))
                    {
                        g.FillEllipse(db, stRect.Left + 8 * s, stRect.Top + (stPillH - stDotSz) * 0.5f, stDotSz, stDotSz);
                    }
                    var stTextRect = new Rectangle(
                        stRect.Left + (int)Math.Round(13 * s) + stDotSz,
                        stRect.Top,
                        Math.Max(10, stRect.Width - (int)Math.Round(20 * s) - stDotSz),
                        stRect.Height);
                    TextRenderer.DrawText(g, cleanStatus, badgeFont, stTextRect, stFg,
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis);
                }

                // Render Visibility Pill
                bool visHover = _visToggleRect.Contains(_hoverPt);
                Color visBg = _showInRecord
                    ? (visHover ? Color.FromArgb(56, 16, 185, 129) : Color.FromArgb(38, 16, 185, 129))
                    : (visHover ? Color.FromArgb(34, 34, 46) : Color.FromArgb(23, 23, 32));
                Color visBorder = _showInRecord
                    ? Color.FromArgb(130, 52, 211, 153)
                    : Color.FromArgb(visHover ? 55 : 28, 255, 255, 255);
                Color visFg = _showInRecord
                    ? Color.FromArgb(167, 243, 208)
                    : (visHover ? Color.FromArgb(244, 244, 245) : Color.FromArgb(180, 180, 192));

                FillAndStrokeRoundRect(g, _visToggleRect, btnH * 0.5f, visBg, visBorder, 1f);
                var eyeBox = new RectangleF(_visToggleRect.Left + 9 * s, _visToggleRect.Top + (btnH - visIconSz) * 0.5f, visIconSz, visIconSz);
                DrawIconEye(g, eyeBox, visFg, _showInRecord, 1.45f * s);
                var visLblRect = new Rectangle(
                    _visToggleRect.Left + (int)Math.Round(13 * s) + visIconSz,
                    _visToggleRect.Top,
                    _visToggleRect.Width - (int)Math.Round(19 * s) - visIconSz,
                    _visToggleRect.Height);
                DrawCenteredLabel(g, visLabel, chipFont, visLblRect, visFg);

                // Render Pin Pill
                bool pinHover = _pinBtnRect.Contains(_hoverPt);
                Color pinBg = _pinTopMost
                    ? (pinHover ? Color.FromArgb(48, 244, 244, 245) : Color.FromArgb(30, 244, 244, 245))
                    : (pinHover ? Color.FromArgb(34, 34, 46) : Color.FromArgb(23, 23, 32));
                Color pinBorder = _pinTopMost
                    ? Color.FromArgb(95, 255, 255, 255)
                    : Color.FromArgb(pinHover ? 55 : 26, 255, 255, 255);
                Color pinFg = _pinTopMost
                    ? Color.FromArgb(244, 244, 245)
                    : Color.FromArgb(161, 161, 170);

                FillAndStrokeRoundRect(g, _pinBtnRect, btnH * 0.5f, pinBg, pinBorder, 1f);
                var pinBox = new RectangleF(_pinBtnRect.Left + 8 * s, _pinBtnRect.Top + (btnH - pinIconSz) * 0.5f, pinIconSz, pinIconSz);
                DrawIconPin(g, pinBox, pinFg, _pinTopMost, 1.4f * s);
                var pinLblRect = new Rectangle(
                    _pinBtnRect.Left + (int)Math.Round(10 * s) + pinIconSz,
                    _pinBtnRect.Top,
                    _pinBtnRect.Width - (int)Math.Round(15 * s) - pinIconSz,
                    _pinBtnRect.Height);
                DrawCenteredLabel(g, pinLabel, chipFont, pinLblRect, pinFg);

                // Render Vector Window Controls (Min / Max / Close)
                DrawVectorWindowButton(g, _minBtnRect, 0, WindowState == FormWindowState.Maximized, _minBtnRect.Contains(_hoverPt), s);
                DrawVectorWindowButton(g, _maxBtnRect, 1, WindowState == FormWindowState.Maximized, _maxBtnRect.Contains(_hoverPt), s);
                DrawVectorWindowButton(g, _closeBtnRect, 2, false, _closeBtnRect.Contains(_hoverPt), s);

                // 3. Center Studio Stage Area (Rounded Matte Monitor + Subtle Studio Grid)
                int stagePadY = (int)Math.Round(10 * s);
                Rectangle stageArea = new Rectangle(
                    padX,
                    headerH + stagePadY,
                    Math.Max(120, Width - padX * 2),
                    Math.Max(90, Height - headerH - dockH - stagePadY * 2));

                float stageRadius = 12f * s;
                FillAndStrokeRoundRect(g, stageArea, stageRadius, Color.FromArgb(5, 5, 8), Color.FromArgb(26, 255, 255, 255), 1f);

                // Clip inside stageArea for subtle studio dot-grid & rounded live video frame
                using (var stageClip = CreateRoundedPath(new RectangleF(stageArea.X + 1, stageArea.Y + 1, stageArea.Width - 2, stageArea.Height - 2), stageRadius - 1f))
                {
                    var prevClip = g.Clip;
                    g.SetClip(stageClip, CombineMode.Intersect);

                    // Subtle studio dot matrix in letterbox/pillarbox matte
                    int gridStep = (int)Math.Round(22 * s);
                    using (var dotBrush = new SolidBrush(Color.FromArgb(16, 255, 255, 255)))
                    {
                        for (int gy = stageArea.Top + gridStep / 2; gy < stageArea.Bottom; gy += gridStep)
                        {
                            for (int gx = stageArea.Left + gridStep / 2; gx < stageArea.Right; gx += gridStep)
                            {
                                g.FillRectangle(dotBrush, gx, gy, 1.3f * s, 1.3f * s);
                            }
                        }
                    }

                    lock (_bmpLock)
                    {
                        if (_frameBmp != null)
                        {
                            int innerMargin = (int)Math.Round(10 * s);
                            int availW = Math.Max(40, stageArea.Width - innerMargin * 2);
                            int availH = Math.Max(30, stageArea.Height - innerMargin * 2);
                            double bmpAspect = (double)_frameBmp.Width / _frameBmp.Height;
                            double boxAspect = (double)availW / availH;
                            int dw, dh;
                            if (bmpAspect > boxAspect)
                            {
                                dw = availW;
                                dh = Math.Max(24, (int)Math.Round(dw / bmpAspect));
                            }
                            else
                            {
                                dh = availH;
                                dw = Math.Max(24, (int)Math.Round(dh * bmpAspect));
                            }
                            int dx = stageArea.Left + (stageArea.Width - dw) / 2;
                            int dy = stageArea.Top + (stageArea.Height - dh) / 2;
                            var videoRect = new RectangleF(dx, dy, dw, dh);
                            float vidRad = 8f * s;

                            // Soft studio shadow behind video frame
                            using (var shadowPath = CreateRoundedPath(new RectangleF(dx - 2 * s, dy + 2 * s, dw + 4 * s, dh + 5 * s), vidRad + 2 * s))
                            using (var shadowBr = new SolidBrush(Color.FromArgb(120, 0, 0, 0)))
                            {
                                g.FillPath(shadowBr, shadowPath);
                            }

                            using (var vidClip = CreateRoundedPath(videoRect, vidRad))
                            {
                                var savedVidClip = g.Clip;
                                g.SetClip(vidClip, CombineMode.Intersect);
                                g.InterpolationMode = InterpolationMode.HighQualityBilinear;
                                g.DrawImage(_frameBmp, Rectangle.Round(videoRect));
                                g.Clip = savedVidClip;

                                Color frameRing = _isRecordingSession
                                    ? (_isPaused ? Color.FromArgb(95, 245, 158, 11) : Color.FromArgb(95, 239, 68, 68))
                                    : Color.FromArgb(38, 255, 255, 255);
                                using (var framePen = new Pen(frameRing, 1.1f))
                                {
                                    g.DrawPath(framePen, vidClip);
                                }
                            }
                        }
                    }

                    g.Clip = prevClip;
                }

                // Floating Stage HUD Pill (Top-Left: Active Scene + Source Type + Resolution + Optional Zoom Pill)
                StudioSceneSpec curScene = null;
                foreach (var sc in _scenes)
                {
                    if (sc.Id == _activeSceneId) { curScene = sc; break; }
                }
                if (curScene == null && _scenes.Count > 0) curScene = _scenes[0];
                if (curScene != null)
                {
                    string modeShort = curScene.TargetMode == "window"
                        ? "Window"
                        : curScene.TargetMode == "freeform"
                            ? "Freeform"
                            : curScene.TargetMode == "region"
                                ? "Area Kotak"
                                : "Fullscreen";
                    bool sameLabel = string.Equals((curScene.Name ?? "").Trim(), modeShort, StringComparison.OrdinalIgnoreCase);
                    string ovText = sameLabel
                        ? string.Format("{0}  ·  60 FPS Ready", curScene.Name)
                        : string.Format("{0}  ·  {1}", curScene.Name, modeShort);

                    int ovH = (int)Math.Round(25 * s);
                    int ovTextW = MeasureTextPx(g, ovText, badgeFont);
                    int ovW = Math.Min(stageArea.Width - (int)Math.Round(24 * s), ovTextW + (int)Math.Round(28 * s));
                    var ovRect = new Rectangle(stageArea.Left + (int)Math.Round(12 * s), stageArea.Top + (int)Math.Round(11 * s), ovW, ovH);

                    FillAndStrokeRoundRect(g, ovRect, ovH * 0.5f, Color.FromArgb(215, 13, 13, 19), Color.FromArgb(42, 255, 255, 255), 1f);
                    using (var accentDot = new SolidBrush(Color.FromArgb(245, 158, 11)))
                    {
                        int dsz = (int)Math.Round(6 * s);
                        g.FillEllipse(accentDot, ovRect.Left + 9 * s, ovRect.Top + (ovH - dsz) * 0.5f, dsz, dsz);
                    }
                    var ovTextRect = new Rectangle(ovRect.Left + (int)Math.Round(19 * s), ovRect.Top, ovRect.Width - (int)Math.Round(26 * s), ovRect.Height);
                    TextRenderer.DrawText(g, ovText, badgeFont, ovTextRect, Color.FromArgb(236, 238, 245),
                        TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis);

                    if (_isZoomActive)
                    {
                        string zTag = "ZOOM AKTIF";
                        int zW = MeasureTextPx(g, zTag, badgeFont) + (int)Math.Round(28 * s);
                        var zRect = new Rectangle(ovRect.Right + (int)Math.Round(6 * s), ovRect.Top, zW, ovH);
                        if (zRect.Right < stageArea.Right - 10)
                        {
                            FillAndStrokeRoundRect(g, zRect, ovH * 0.5f, Color.FromArgb(210, 12, 42, 62), Color.FromArgb(135, 56, 189, 248), 1f);
                            DrawIconSearchZoom(g, new RectangleF(zRect.Left + 8 * s, zRect.Top + (ovH - 12 * s) * 0.5f, 12 * s, 12 * s), Color.FromArgb(125, 211, 252), 1.4f * s);
                            var zTxtRect = new Rectangle(zRect.Left + (int)Math.Round(22 * s), zRect.Top, zRect.Width - (int)Math.Round(26 * s), zRect.Height);
                            DrawCenteredLabel(g, zTag, badgeFont, zTxtRect, Color.FromArgb(224, 242, 254));
                        }
                    }
                }

                // 4. Bottom Multi-Scene & Transport Dock (#0E0E14)
                int dockY = Height - dockH;
                using (var dBg = new SolidBrush(Color.FromArgb(14, 14, 20)))
                using (var dLine = new Pen(Color.FromArgb(22, 255, 255, 255), 1f))
                {
                    g.FillRectangle(dBg, 0, dockY, Width, dockH);
                    g.DrawLine(dLine, 0, dockY, Width, dockY);
                }

                int dockBtnH = (int)Math.Round(34 * s);
                int dockBtnY = dockY + (dockH - dockBtnH) / 2;
                int trx = Width - padX;
                int dockGap = (int)Math.Round(7 * s);

                _zoomBtnRect = Rectangle.Empty;
                _pauseBtnRect = Rectangle.Empty;

                if (_isRecordingSession)
                {
                    // Stop / Simpan Capsule
                    string stopText = "Simpan";
                    int stopIconSz = (int)Math.Round(10 * s);
                    int stopW = MeasureTextPx(g, stopText, dockFont) + stopIconSz + (int)Math.Round(28 * s);
                    _recStopBtnRect = new Rectangle(trx - stopW, dockBtnY, stopW, dockBtnH);
                    trx -= (stopW + dockGap);

                    bool stopHover = _recStopBtnRect.Contains(_hoverPt);
                    FillAndStrokeRoundRect(g, _recStopBtnRect, dockBtnH * 0.5f,
                        stopHover ? Color.FromArgb(239, 68, 68) : Color.FromArgb(220, 38, 38),
                        Color.FromArgb(90, 255, 255, 255), 1f);
                    using (var sb = new SolidBrush(Color.White))
                    {
                        float sq = 8.5f * s;
                        FillAndStrokeRoundRect(g,
                            new Rectangle((int)Math.Round(_recStopBtnRect.Left + 12 * s), (int)Math.Round(_recStopBtnRect.Top + (dockBtnH - sq) * 0.5f), (int)Math.Round(sq), (int)Math.Round(sq)),
                            2f * s, Color.White, Color.Transparent, 0f);
                    }
                    DrawCenteredLabel(g, stopText, dockFont,
                        new Rectangle(_recStopBtnRect.Left + (int)Math.Round(22 * s), _recStopBtnRect.Top, _recStopBtnRect.Width - (int)Math.Round(28 * s), _recStopBtnRect.Height),
                        Color.White);

                    // Pause / Lanjut Capsule
                    string pauseText = _isPaused ? "Lanjut" : "Jeda";
                    int pauseW = MeasureTextPx(g, pauseText, dockFont) + (int)Math.Round(34 * s);
                    _pauseBtnRect = new Rectangle(trx - pauseW, dockBtnY, pauseW, dockBtnH);
                    trx -= (pauseW + dockGap);

                    bool pauseHover = _pauseBtnRect.Contains(_hoverPt);
                    FillAndStrokeRoundRect(g, _pauseBtnRect, dockBtnH * 0.5f,
                        pauseHover ? Color.FromArgb(58, 245, 158, 11) : Color.FromArgb(36, 245, 158, 11),
                        Color.FromArgb(110, 245, 158, 11), 1f);
                    Color pauseFg = Color.FromArgb(253, 230, 138);
                    using (var pb = new SolidBrush(pauseFg))
                    {
                        float ix = _pauseBtnRect.Left + 12 * s;
                        float iy = _pauseBtnRect.Top + (dockBtnH - 10 * s) * 0.5f;
                        if (_isPaused)
                        {
                            g.FillPolygon(pb, new PointF[]
                            {
                                new PointF(ix, iy),
                                new PointF(ix, iy + 10 * s),
                                new PointF(ix + 8.5f * s, iy + 5 * s)
                            });
                        }
                        else
                        {
                            g.FillRectangle(pb, ix, iy, 2.8f * s, 10 * s);
                            g.FillRectangle(pb, ix + 5.2f * s, iy, 2.8f * s, 10 * s);
                        }
                    }
                    DrawCenteredLabel(g, pauseText, dockFont,
                        new Rectangle(_pauseBtnRect.Left + (int)Math.Round(22 * s), _pauseBtnRect.Top, _pauseBtnRect.Width - (int)Math.Round(28 * s), _pauseBtnRect.Height),
                        pauseFg);

                    // Zoom Capsule
                    string zoomText = _isZoomActive ? "Zoom On" : "Zoom";
                    int zoomW = MeasureTextPx(g, zoomText, dockFont) + (int)Math.Round(34 * s);
                    _zoomBtnRect = new Rectangle(trx - zoomW, dockBtnY, zoomW, dockBtnH);
                    trx -= (zoomW + (int)Math.Round(12 * s));

                    bool zoomHover = _zoomBtnRect.Contains(_hoverPt);
                    Color zFill = _isZoomActive
                        ? (zoomHover ? Color.FromArgb(65, 56, 189, 248) : Color.FromArgb(45, 56, 189, 248))
                        : (zoomHover ? Color.FromArgb(36, 36, 48) : Color.FromArgb(23, 23, 32));
                    Color zBor = _isZoomActive ? Color.FromArgb(145, 56, 189, 248) : Color.FromArgb(35, 255, 255, 255);
                    Color zFg = _isZoomActive ? Color.FromArgb(224, 242, 254) : Color.FromArgb(228, 228, 235);
                    FillAndStrokeRoundRect(g, _zoomBtnRect, dockBtnH * 0.5f, zFill, zBor, 1f);
                    DrawIconSearchZoom(g, new RectangleF(_zoomBtnRect.Left + 10 * s, _zoomBtnRect.Top + (dockBtnH - 13 * s) * 0.5f, 13 * s, 13 * s), zFg, 1.5f * s);
                    DrawCenteredLabel(g, zoomText, dockFont,
                        new Rectangle(_zoomBtnRect.Left + (int)Math.Round(24 * s), _zoomBtnRect.Top, _zoomBtnRect.Width - (int)Math.Round(30 * s), _zoomBtnRect.Height),
                        zFg);
                }
                else
                {
                    // Idle Primary CTA: "Mulai Rekam" (Full Capsule, Crisp Single-Line, Red Record Dot)
                    string startText = "Mulai Rekam";
                    int startTextW = MeasureTextPx(g, startText, dockFont);
                    int startW = startTextW + (int)Math.Round(38 * s);
                    _recStopBtnRect = new Rectangle(trx - startW, dockBtnY, startW, dockBtnH);
                    trx -= (startW + (int)Math.Round(12 * s));

                    bool startHover = _recStopBtnRect.Contains(_hoverPt);
                    FillAndStrokeRoundRect(g, _recStopBtnRect, dockBtnH * 0.5f,
                        startHover ? Color.FromArgb(255, 255, 255) : Color.FromArgb(244, 244, 245),
                        Color.Transparent, 0f);
                    using (var recDot = new SolidBrush(Color.FromArgb(239, 68, 68)))
                    {
                        float dsz = 8.5f * s;
                        g.FillEllipse(recDot, _recStopBtnRect.Left + 13 * s, _recStopBtnRect.Top + (dockBtnH - dsz) * 0.5f, dsz, dsz);
                    }
                    DrawCenteredLabel(g, startText, dockFont,
                        new Rectangle(_recStopBtnRect.Left + (int)Math.Round(24 * s), _recStopBtnRect.Top, _recStopBtnRect.Width - (int)Math.Round(32 * s), _recStopBtnRect.Height),
                        Color.FromArgb(9, 9, 13));
                }

                // Left Multi-Scene Pills (Full-Capsule Quiet Redesign v2.0 + Scroll Clip)
                _scenePillRects.Clear();
                int sceneAreaRight = Math.Max(padX + 60, trx);
                int scenePillH = (int)Math.Round(32 * s);
                int scenePillY = dockY + (dockH - scenePillH) / 2;
                _sceneBarBounds = new Rectangle(padX, scenePillY - 2, Math.Max(40, sceneAreaRight - padX), scenePillH + 4);

                // Calculate total scene pills width so we clamp _sceneScrollOffset cleanly
                int pillGap = (int)Math.Round(5 * s);
                int badgeCircleSz = (int)Math.Round(17 * s);
                var measuredWidths = new int[_scenes.Count];
                int totalSceneW = 0;
                for (int i = 0; i < _scenes.Count; i++)
                {
                    string rawName = _scenes[i].Name ?? ("Scene " + (i + 1));
                    string cleanName = rawName.Length > 18 ? rawName.Substring(0, 17) + "…" : rawName;
                    int tw = MeasureTextPx(g, cleanName, badgeFont);
                    int pw = badgeCircleSz + tw + (int)Math.Round(20 * s);
                    measuredWidths[i] = pw;
                    totalSceneW += pw + (i > 0 ? pillGap : 0);
                }
                int maxScroll = Math.Max(0, totalSceneW - _sceneBarBounds.Width);
                if (_sceneScrollOffset > maxScroll) _sceneScrollOffset = maxScroll;

                var savedDockClip = g.Clip;
                g.SetClip(_sceneBarBounds, CombineMode.Intersect);

                int sx = padX - _sceneScrollOffset;
                for (int i = 0; i < _scenes.Count; i++)
                {
                    var sc = _scenes[i];
                    string rawName = sc.Name ?? ("Scene " + (i + 1));
                    string cleanName = rawName.Length > 18 ? rawName.Substring(0, 17) + "…" : rawName;
                    int pw = measuredWidths[i];
                    var pr = new Rectangle(sx, scenePillY, pw, scenePillH);

                    if (pr.Right >= _sceneBarBounds.Left && pr.Left <= _sceneBarBounds.Right)
                    {
                        bool active = sc.Id == _activeSceneId || (string.IsNullOrEmpty(_activeSceneId) && i == 0);
                        bool hovered = pr.Contains(_hoverPt);

                        Color pBg = active
                            ? Color.FromArgb(244, 244, 245)
                            : (hovered ? Color.FromArgb(32, 32, 44) : Color.FromArgb(22, 22, 31));
                        Color pBorder = active
                            ? Color.Transparent
                            : Color.FromArgb(hovered ? 52 : 24, 255, 255, 255);
                        Color pFg = active
                            ? Color.FromArgb(9, 9, 13)
                            : (hovered ? Color.FromArgb(244, 244, 245) : Color.FromArgb(168, 168, 180));

                        FillAndStrokeRoundRect(g, pr, scenePillH * 0.5f, pBg, pBorder, 1f);

                        // Keycap index circle (1..N)
                        var numRect = new Rectangle(
                            pr.Left + (int)Math.Round(7 * s),
                            pr.Top + (scenePillH - badgeCircleSz) / 2,
                            badgeCircleSz,
                            badgeCircleSz);
                        Color numBg = active ? Color.FromArgb(26, 9, 9, 13) : Color.FromArgb(26, 255, 255, 255);
                        Color numFg = active ? Color.FromArgb(24, 24, 30) : Color.FromArgb(190, 190, 205);
                        FillAndStrokeRoundRect(g, numRect, badgeCircleSz * 0.5f, numBg, Color.Transparent, 0f);
                        DrawCenteredLabel(g, (i + 1).ToString(CultureInfo.InvariantCulture), numFont, numRect, numFg);

                        var lblRect = new Rectangle(
                            numRect.Right + (int)Math.Round(5 * s),
                            pr.Top,
                            pr.Width - badgeCircleSz - (int)Math.Round(16 * s),
                            pr.Height);
                        DrawCenteredLabel(g, cleanName, badgeFont, lblRect, pFg);

                        var clippedHit = Rectangle.Intersect(pr, _sceneBarBounds);
                        if (clippedHit.Width > 8)
                        {
                            _scenePillRects.Add(new KeyValuePair<string, Rectangle>(sc.Id, clippedHit));
                        }
                    }
                    sx += pw + pillGap;
                }

                g.Clip = savedDockClip;
            }

            // Subtle Resize Corner Grip Dots (Bottom-Right) & Outer Hairline Frame
            if (WindowState == FormWindowState.Normal)
            {
                using (var gripBr = new SolidBrush(Color.FromArgb(55, 255, 255, 255)))
                {
                    int gx = Width - (int)Math.Round(7 * s);
                    int gy = Height - (int)Math.Round(7 * s);
                    int step = (int)Math.Round(3.5f * s);
                    g.FillEllipse(gripBr, gx, gy, 2f * s, 2f * s);
                    g.FillEllipse(gripBr, gx - step, gy, 2f * s, 2f * s);
                    g.FillEllipse(gripBr, gx, gy - step, 2f * s, 2f * s);
                }
            }

            using (var outerPen = new Pen(Color.FromArgb(34, 255, 255, 255), 1f))
            {
                g.DrawRectangle(outerPen, 0, 0, Width - 1, Height - 1);
            }
        }

        private static void DrawVectorWindowButton(Graphics g, Rectangle r, int kind, bool isMaximized, bool hovered, float s)
        {
            if (hovered)
            {
                Color hoverBg = kind == 2 ? Color.FromArgb(225, 239, 68, 68) : Color.FromArgb(32, 255, 255, 255);
                FillAndStrokeRoundRect(g, r, 7f * s, hoverBg, Color.Transparent, 0f);
            }

            Color stroke = (hovered && kind == 2)
                ? Color.White
                : (hovered ? Color.FromArgb(244, 244, 245) : Color.FromArgb(175, 175, 188));
            float cx = r.X + r.Width * 0.5f;
            float cy = r.Y + r.Height * 0.5f;

            using (var pen = new Pen(stroke, 1.45f * s) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
            {
                if (kind == 0) // Minimize
                {
                    float hw = 4.5f * s;
                    g.DrawLine(pen, cx - hw, cy + 0.5f * s, cx + hw, cy + 0.5f * s);
                }
                else if (kind == 1) // Maximize / Restore
                {
                    float sz = 8.5f * s;
                    if (isMaximized)
                    {
                        float sub = 6.8f * s;
                        g.DrawRectangle(pen, cx - sub * 0.55f, cy - sub * 0.35f, sub, sub);
                        g.DrawLine(pen, cx - sub * 0.25f, cy - sub * 0.65f, cx + sub * 0.75f, cy - sub * 0.65f);
                        g.DrawLine(pen, cx + sub * 0.75f, cy - sub * 0.65f, cx + sub * 0.75f, cy + sub * 0.35f);
                    }
                    else
                    {
                        g.DrawRectangle(pen, cx - sz * 0.5f, cy - sz * 0.5f, sz, sz);
                    }
                }
                else // Close
                {
                    float hw = 4.2f * s;
                    g.DrawLine(pen, cx - hw, cy - hw, cx + hw, cy + hw);
                    g.DrawLine(pen, cx + hw, cy - hw, cx - hw, cy + hw);
                }
            }
        }
    }

    private sealed class FloatingStudioPreviewHost : IDisposable
    {
        private Thread _uiThread;
        private FloatingStudioPreviewForm _form;
        private readonly ManualResetEventSlim _ready = new ManualResetEventSlim(false);
        public Rectangle? LastBounds;
        public bool IsOpen { get { return _form != null && !_form.IsDisposed; } }

        public void Open(
            bool isRecordingSession,
            List<StudioSceneSpec> scenes,
            string activeSceneId,
            bool showInRecord,
            Rectangle? initialBounds,
            Action<string> onSelectScene,
            Action<bool> onCaptureVisChanged,
            Action<string> onTransportAction,
            Action<Rectangle> onUserClosed)
        {
            if (IsOpen) return;
            _ready.Reset();
            _uiThread = new Thread(() =>
            {
                EnablePerMonitorDpi();
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                var f = new FloatingStudioPreviewForm(
                    isRecordingSession,
                    scenes,
                    activeSceneId,
                    showInRecord,
                    initialBounds ?? LastBounds,
                    onSelectScene,
                    onCaptureVisChanged,
                    onTransportAction);
                LastBounds = f.Bounds;
                f.Move += (s, e) => { if (f.WindowState == FormWindowState.Normal) LastBounds = f.Bounds; };
                f.Resize += (s, e) => { if (f.WindowState == FormWindowState.Normal) LastBounds = f.Bounds; };
                f.Shown += (s, e) => _ready.Set();
                f.FormClosed += (s, e) =>
                {
                    _ready.Set();
                    if (onUserClosed != null) onUserClosed(LastBounds ?? Rectangle.Empty);
                };
                _form = f;
                Application.Run(f);
                _form = null;
            });
            _uiThread.IsBackground = true;
            _uiThread.SetApartmentState(ApartmentState.STA);
            _uiThread.Start();
            _ready.Wait(1500);
        }

        public void SetShowInRecord(bool show)
        {
            var f = _form;
            if (f != null && !f.IsDisposed) f.SetShowInRecordExternal(show);
        }

        public void UpdateScenes(List<StudioSceneSpec> scenes, string activeId)
        {
            var f = _form;
            if (f != null && !f.IsDisposed) f.UpdateScenesExternal(scenes, activeId);
        }

        public unsafe void PushFrame(byte* bottomUpRgb32, int w, int h, string badge, bool isPaused, bool isZoomActive)
        {
            var f = _form;
            if (f != null && !f.IsDisposed) f.PushPreviewFrameBottomUp(bottomUpRgb32, w, h, badge, isPaused, isZoomActive);
        }

        public void Close()
        {
            var f = _form;
            if (f != null && !f.IsDisposed)
            {
                try
                {
                    if (f.InvokeRequired) f.BeginInvoke(new Action(() => { try { f.Close(); } catch { } }));
                    else f.Close();
                }
                catch { }
            }
            if (_uiThread != null && _uiThread.IsAlive) _uiThread.Join(600);
            _form = null;
        }

        public void Dispose()
        {
            Close();
            _ready.Dispose();
        }
    }

    private sealed class TripleFrameBuffer
    {
        private readonly byte[][] _slots;
        private readonly int[] _slotW = new int[3];
        private readonly int[] _slotH = new int[3];
        private int _latestIdx = -1;
        private int _writerSpare = 0;
        private int _readerBuf = 1;
        private readonly object _swapLock = new object();
        public long FramesProduced;

        public TripleFrameBuffer(int initialW, int initialH)
        {
            int cb = Math.Max(64 * 64 * 4, initialW * initialH * 4);
            _slots = new byte[3][]
            {
                new byte[cb],
                new byte[cb],
                new byte[cb],
            };
            for (int i = 0; i < 3; i++)
            {
                _slotW[i] = initialW;
                _slotH[i] = initialH;
            }
        }

        public byte[] AcquireWriteBuffer(int w, int h)
        {
            int needed = w * h * 4;
            lock (_swapLock)
            {
                if (_slots[_writerSpare].Length < needed)
                {
                    _slots[_writerSpare] = new byte[needed];
                }
                _slotW[_writerSpare] = w;
                _slotH[_writerSpare] = h;
                return _slots[_writerSpare];
            }
        }

        public void PublishWriteBuffer()
        {
            lock (_swapLock)
            {
                int full = _writerSpare;
                for (int i = 0; i < 3; i++)
                {
                    if (i != full && i != _readerBuf)
                    {
                        _writerSpare = i;
                        break;
                    }
                }
                _latestIdx = full;
                FramesProduced++;
            }
        }

        public byte[] AcquireLatestReadBuffer(out int w, out int h)
        {
            lock (_swapLock)
            {
                if (_latestIdx >= 0)
                {
                    _readerBuf = _latestIdx;
                    _latestIdx = -1;
                }
                w = _slotW[_readerBuf];
                h = _slotH[_readerBuf];
                return _slots[_readerBuf];
            }
        }
    }

    private static unsafe void CopyTopDownFrameRaw(
        byte* srcBase,
        int srcPitch,
        int width,
        int height,
        byte[] dstTopDown)
    {
        int rowBytes = width * 4;
        fixed (byte* dstBase = dstTopDown)
        {
            if (srcPitch == rowBytes)
            {
                Buffer.MemoryCopy(srcBase, dstBase, (long)rowBytes * height, (long)rowBytes * height);
            }
            else
            {
                for (int y = 0; y < height; y++)
                {
                    Buffer.MemoryCopy(srcBase + y * srcPitch, dstBase + y * rowBytes, rowBytes, rowBytes);
                }
            }
        }
    }

    private static unsafe void BlendCrossfadeBottomUp(byte* curBase, byte[] prevBottomUp, int totalBytes, int curWeight256)
    {
        if (prevBottomUp == null || prevBottomUp.Length < totalBytes || curWeight256 >= 255) return;
        uint wCur = (uint)Math.Max(0, Math.Min(256, curWeight256));
        uint wPrev = 256u - wCur;
        int pixelCount = totalBytes / 4;
        fixed (byte* prevBytes = prevBottomUp)
        {
            uint* cp = (uint*)curBase;
            uint* pp = (uint*)prevBytes;
            for (int i = 0; i < pixelCount; i++)
            {
                uint c = cp[i];
                uint p = pp[i];
                uint rb = (((c & 0x00FF00FFu) * wCur + (p & 0x00FF00FFu) * wPrev) >> 8) & 0x00FF00FFu;
                uint g = ((((c >> 8) & 0x000000FFu) * wCur + ((p >> 8) & 0x000000FFu) * wPrev)) & 0x0000FF00u;
                cp[i] = 0xFF000000u | rb | g;
            }
        }
    }

    private static unsafe void SampleViewportToBottomUpRgb32(
        byte[] srcTopDown,
        int srcW,
        int srcH,
        double viewLeft,
        double viewTop,
        double viewW,
        double viewH,
        byte* dstBottomUpBase,
        int dstW,
        int dstH,
        byte[] freeformMask,
        int[] x0Lut,
        int[] x1Lut,
        uint[] wxLut,
        double clickRelX,
        double clickRelY,
        double clickProgress)
    {
        fixed (byte* srcBase = srcTopDown)
        fixed (byte* maskBase = freeformMask)
        {
            bool unzoomedSameSize =
                srcW == dstW &&
                srcH == dstH &&
                Math.Abs(viewW - srcW) < 0.5 &&
                Math.Abs(viewH - srcH) < 0.5 &&
                viewLeft < 0.5 &&
                viewTop < 0.5;
            bool hasMask = (freeformMask != null && freeformMask.Length == srcW * srcH);

            if (unzoomedSameSize && !hasMask && clickProgress < 0)
            {
                int rowBytes = dstW * 4;
                for (int dy = 0; dy < dstH; dy++)
                {
                    int visualY = dstH - 1 - dy;
                    Buffer.MemoryCopy(
                        srcBase + visualY * rowBytes,
                        dstBottomUpBase + dy * rowBytes,
                        rowBytes,
                        rowBytes);
                }
                return;
            }

            double srcAspect = viewW / Math.Max(1.0, viewH);
            double dstAspect = (double)dstW / Math.Max(1, dstH);
            int fitW = dstW;
            int fitH = dstH;
            int fitX = 0;
            int fitY = 0;

            if (Math.Abs(srcAspect - dstAspect) > 0.025)
            {
                if (srcAspect > dstAspect)
                {
                    fitW = dstW;
                    fitH = Math.Max(2, (int)Math.Round(dstW / srcAspect));
                    fitY = (dstH - fitH) / 2;
                }
                else
                {
                    fitH = dstH;
                    fitW = Math.Max(2, (int)Math.Round(dstH * srcAspect));
                    fitX = (dstW - fitW) / 2;
                }

                uint* allPx = (uint*)dstBottomUpBase;
                int totalPx = dstW * dstH;
                for (int i = 0; i < totalPx; i++) allPx[i] = 0xFF09090Du;
            }

            double invFitW = viewW / fitW;
            double maxSx = srcW - 1.0001;
            for (int dx = 0; dx < fitW; dx++)
            {
                double sx = viewLeft + ((dx + 0.5) * invFitW) - 0.5;
                if (sx < 0.0) sx = 0.0;
                else if (sx > maxSx) sx = maxSx;
                int ix0 = (int)sx;
                int ix1 = ix0 + 1 < srcW ? ix0 + 1 : ix0;
                uint wx = (uint)((sx - ix0) * 256.0);
                x0Lut[dx] = ix0;
                x1Lut[dx] = ix1;
                wxLut[dx] = wx;
            }

            double invFitH = viewH / fitH;
            double maxSy = srcH - 1.0001;
            int srcStride = srcW * 4;

            for (int fdy = 0; fdy < fitH; fdy++)
            {
                int visualY = fitY + fdy;
                int bottomDy = dstH - 1 - visualY;
                double sy = viewTop + ((fdy + 0.5) * invFitH) - 0.5;
                if (sy < 0.0) sy = 0.0;
                else if (sy > maxSy) sy = maxSy;
                int iy0 = (int)sy;
                int iy1 = iy0 + 1 < srcH ? iy0 + 1 : iy0;
                uint wy = (uint)((sy - iy0) * 256.0);
                uint iwy = 256u - wy;

                uint* r0 = (uint*)(srcBase + iy0 * srcStride);
                uint* r1 = (uint*)(srcBase + iy1 * srcStride);
                uint* dstRow = (uint*)(dstBottomUpBase + bottomDy * dstW * 4) + fitX;

                for (int dx = 0; dx < fitW; dx++)
                {
                    int x0 = x0Lut[dx];
                    int x1 = x1Lut[dx];
                    uint wx = wxLut[dx];
                    uint iwx = 256u - wx;

                    uint p00 = r0[x0];
                    uint p01 = r0[x1];
                    uint p10 = r1[x0];
                    uint p11 = r1[x1];

                    uint rbTop = (((p00 & 0x00FF00FFu) * iwx) + ((p01 & 0x00FF00FFu) * wx)) >> 8;
                    uint gTop = ((((p00 >> 8) & 0x000000FFu) * iwx) + (((p01 >> 8) & 0x000000FFu) * wx)) >> 8;

                    uint rbBot = (((p10 & 0x00FF00FFu) * iwx) + ((p11 & 0x00FF00FFu) * wx)) >> 8;
                    uint gBot = ((((p10 >> 8) & 0x000000FFu) * iwx) + (((p11 >> 8) & 0x000000FFu) * wx)) >> 8;

                    uint rb = (((rbTop & 0x00FF00FFu) * iwy + (rbBot & 0x00FF00FFu) * wy) >> 8) & 0x00FF00FFu;
                    uint g = (gTop * iwy + gBot * wy) & 0x0000FF00u;
                    uint px = 0xFF000000u | rb | g;

                    if (hasMask)
                    {
                        byte a = maskBase[iy0 * srcW + x0];
                        if (a == 0)
                        {
                            px = 0xFF09090Du;
                        }
                        else if (a < 250)
                        {
                            uint bCh = (((px & 0xFFu) * a) + (0x0Du * (255u - a))) >> 8;
                            uint gCh = ((((px >> 8) & 0xFFu) * a) + (0x09u * (255u - a))) >> 8;
                            uint rCh = ((((px >> 16) & 0xFFu) * a) + (0x09u * (255u - a))) >> 8;
                            px = 0xFF000000u | (rCh << 16) | (gCh << 8) | bCh;
                        }
                    }

                    dstRow[dx] = px;
                }
            }

            if (clickProgress >= 0.0 && clickProgress <= 1.0 &&
                clickRelX >= viewLeft && clickRelX <= viewLeft + viewW &&
                clickRelY >= viewTop && clickRelY <= viewTop + viewH)
            {
                int cxOut = fitX + (int)Math.Round(((clickRelX - viewLeft) / viewW) * fitW);
                int cyVisual = fitY + (int)Math.Round(((clickRelY - viewTop) / viewH) * fitH);
                double radius = 9.0 + clickProgress * 18.0;
                double thickness = 2.4;
                uint alpha = (uint)Math.Max(0, Math.Min(195, (int)((1.0 - clickProgress) * 195.0)));
                if (alpha > 8)
                {
                    int minX = Math.Max(0, (int)(cxOut - radius - 3));
                    int maxX = Math.Min(dstW - 1, (int)(cxOut + radius + 3));
                    int minY = Math.Max(0, (int)(cyVisual - radius - 3));
                    int maxY = Math.Min(dstH - 1, (int)(cyVisual + radius + 3));

                    for (int vy = minY; vy <= maxY; vy++)
                    {
                        int dy = dstH - 1 - vy;
                        uint* row = (uint*)(dstBottomUpBase + dy * dstW * 4);
                        for (int vx = minX; vx <= maxX; vx++)
                        {
                            double dist = Math.Sqrt((vx - cxOut) * (vx - cxOut) + (vy - cyVisual) * (vy - cyVisual));
                            double edge = Math.Abs(dist - radius);
                            if (edge <= thickness)
                            {
                                uint ringA = (uint)(alpha * (1.0 - edge / thickness));
                                uint invRingA = 255u - ringA;
                                uint dstPx = row[vx];
                                uint bCh = (((dstPx & 0xFFu) * invRingA) + (248u * ringA)) >> 8;
                                uint gCh = ((((dstPx >> 8) & 0xFFu) * invRingA) + (189u * ringA)) >> 8;
                                uint rCh = ((((dstPx >> 16) & 0xFFu) * invRingA) + (56u * ringA)) >> 8;
                                row[vx] = 0xFF000000u | (rCh << 16) | (gCh << 8) | bCh;
                            }
                        }
                    }
                }
            }
        }
    }

    private sealed class WasapiEndpointReader : IDisposable
    {
        public IAudioClient Client;
        public IAudioCaptureClient Capture;
        private readonly Queue<short> _fifo = new Queue<short>(48000 * 2);

        public static WasapiEndpointReader TryOpen(bool loopback)
        {
            try
            {
                var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
                IMMDevice dev;
                int hr = enumerator.GetDefaultAudioEndpoint(loopback ? 0 : 1, 0, out dev);
                if (hr != 0 || dev == null) return null;

                Guid iidClient = new Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
                object obj;
                if (dev.Activate(ref iidClient, 23, IntPtr.Zero, out obj) != 0 || obj == null) return null;
                var client = (IAudioClient)obj;

                var wfx = new WAVEFORMATEX
                {
                    wFormatTag = 1,
                    nChannels = 2,
                    nSamplesPerSec = 48000,
                    wBitsPerSample = 16,
                    nBlockAlign = 4,
                    nAvgBytesPerSec = 48000 * 4,
                    cbSize = 0
                };
                uint flags = (loopback ? 0x00020000u : 0u) | 0x88000000u; // AUTOCONVERTPCM | SRC_DEFAULT_QUALITY
                if (client.Initialize(0, flags, 1000000, 0, ref wfx, IntPtr.Zero) != 0) return null;

                Guid iidCap = new Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317");
                object capObj;
                if (client.GetService(ref iidCap, out capObj) != 0 || capObj == null) return null;
                var cap = (IAudioCaptureClient)capObj;

                if (client.Start() != 0) return null;
                return new WasapiEndpointReader { Client = client, Capture = cap };
            }
            catch
            {
                return null;
            }
        }

        public unsafe void DrainPackets(bool discard)
        {
            if (Capture == null) return;
            uint pktFrames;
            while (Capture.GetNextPacketSize(out pktFrames) == 0 && pktFrames > 0)
            {
                IntPtr dataPtr;
                uint numFrames, flags;
                ulong devPos, qpcPos;
                if (Capture.GetBuffer(out dataPtr, out numFrames, out flags, out devPos, out qpcPos) != 0) break;
                try
                {
                    if (!discard && numFrames > 0)
                    {
                        bool silent = (flags & 0x2) != 0 || dataPtr == IntPtr.Zero; // AUDCLNT_BUFFERFLAGS_SILENT
                        int totalSamples = (int)numFrames * 2;
                        if (_fifo.Count < 48000 * 4)
                        {
                            if (silent)
                            {
                                for (int i = 0; i < totalSamples; i++) _fifo.Enqueue(0);
                            }
                            else
                            {
                                short* sp = (short*)dataPtr;
                                for (int i = 0; i < totalSamples; i++) _fifo.Enqueue(sp[i]);
                            }
                        }
                    }
                }
                finally
                {
                    Capture.ReleaseBuffer(numFrames);
                }
            }
        }

        public int PopSamples(short[] dst, int count)
        {
            int n = Math.Min(count, _fifo.Count);
            for (int i = 0; i < n; i++) dst[i] = _fifo.Dequeue();
            for (int i = n; i < count; i++) dst[i] = 0;
            return n;
        }

        public void Dispose()
        {
            try { if (Client != null) Client.Stop(); } catch { }
            try { if (Capture != null) Marshal.ReleaseComObject(Capture); } catch { }
            try { if (Client != null) Marshal.ReleaseComObject(Client); } catch { }
            Capture = null;
            Client = null;
        }
    }

    private sealed class ActiveSceneRuntime
    {
        public string Id;
        public string Name;
        public string Mode;
        public int DisplayIdx;
        public Rectangle MonBounds;
        public Rectangle CapScreenRect;
        public IntPtr TargetHwnd;
        public int SrcW;
        public int SrcH;
        public byte[] FreeformMask;
        public ZoomToMouseController ZoomCtrl;
    }

    private static readonly object StdoutSync = new object();

    private static void EmitJsonLine(string line)
    {
        lock (StdoutSync)
        {
            Console.WriteLine(line);
            Console.Out.Flush();
        }
    }

    private static Rectangle? ParsePreviewBounds(string raw)
    {
        if (string.IsNullOrEmpty(raw)) return null;
        string[] parts = raw.Split(',');
        if (parts.Length != 4) return null;
        int x, y, w, h;
        if (int.TryParse(parts[0], NumberStyles.Integer, CultureInfo.InvariantCulture, out x) &&
            int.TryParse(parts[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out y) &&
            int.TryParse(parts[2], NumberStyles.Integer, CultureInfo.InvariantCulture, out w) &&
            int.TryParse(parts[3], NumberStyles.Integer, CultureInfo.InvariantCulture, out h) &&
            w >= 500 && h >= 340)
        {
            return new Rectangle(x, y, w, h);
        }
        return null;
    }

    private static List<StudioSceneSpec> BuildInitialScenesFromOpts(Dictionary<string, string> opts)
    {
        string b64 = opts.ContainsKey("scenes-b64") ? opts["scenes-b64"] : "";
        var list = ParseScenesFromBase64(b64);
        if (list != null && list.Count > 0) return list;

        string fallbackMode = opts.ContainsKey("mode") ? opts["mode"] : "desktop";
        if (fallbackMode == "rect") fallbackMode = "region";
        var single = new StudioSceneSpec
        {
            Id = opts.ContainsKey("active-scene") && !string.IsNullOrEmpty(opts["active-scene"]) ? opts["active-scene"] : "scene-1",
            Name = "Scene 1",
            TargetMode = fallbackMode,
            DisplayIndex = ParseInt(opts, "display", 0),
            X = ParseInt(opts, "x", 0),
            Y = ParseInt(opts, "y", 0),
            Width = ParseInt(opts, "w", 1280),
            Height = ParseInt(opts, "h", 720),
            WindowHwnd = opts.ContainsKey("hwnd") ? ParseLong(opts["hwnd"], 0) : 0,
            WindowTitle = opts.ContainsKey("window-title") ? opts["window-title"] : "",
            MaskPath = opts.ContainsKey("mask") ? opts["mask"] : "",
            ZoomMode = opts.ContainsKey("zoom-mode") ? opts["zoom-mode"] : "off",
            ZoomScale = Math.Max(1.2, Math.Min(4.0, ParseFloat(opts, "zoom-scale", 2.0f))),
            ZoomSpeed = opts.ContainsKey("zoom-speed") ? opts["zoom-speed"] : "balanced"
        };
        return new List<StudioSceneSpec> { single };
    }

    private static ActiveSceneRuntime ResolveSceneRuntime(StudioSceneSpec spec)
    {
        Rectangle virt = SystemInformation.VirtualScreen;
        Screen[] screens = Screen.AllScreens;
        int disp = spec != null ? spec.DisplayIndex : 0;
        Screen targetScreen = (disp >= 0 && disp < screens.Length)
            ? screens[disp]
            : (Screen.PrimaryScreen ?? (screens.Length > 0 ? screens[0] : null));
        Rectangle monBounds = targetScreen != null ? targetScreen.Bounds : virt;

        string mode = (spec != null && !string.IsNullOrEmpty(spec.TargetMode))
            ? spec.TargetMode.Trim().ToLowerInvariant()
            : "desktop";
        if (mode == "rect") mode = "region";

        Rectangle capScreenRect = monBounds;
        IntPtr targetHwnd = (spec != null && spec.WindowHwnd != 0) ? new IntPtr(spec.WindowHwnd) : IntPtr.Zero;

        if (mode == "window")
        {
            if (targetHwnd == IntPtr.Zero || !IsWindow(targetHwnd))
            {
                targetHwnd = IntPtr.Zero;
                string titleHint = spec != null && spec.WindowTitle != null ? spec.WindowTitle.Trim() : "";
                if (!string.IsNullOrEmpty(titleHint))
                {
                    var wins = EnumVisibleTopWindows();
                    foreach (var w in wins)
                    {
                        if (string.Equals(w.Title, titleHint, StringComparison.OrdinalIgnoreCase) ||
                            w.Title.IndexOf(titleHint, StringComparison.OrdinalIgnoreCase) >= 0 ||
                            string.Equals(w.ProcessName, titleHint, StringComparison.OrdinalIgnoreCase))
                        {
                            targetHwnd = w.Hwnd;
                            break;
                        }
                    }
                }
            }

            if (targetHwnd != IntPtr.Zero && IsWindow(targetHwnd))
            {
                RECT wr;
                if (DwmGetWindowAttribute(targetHwnd, 9, out wr, Marshal.SizeOf(typeof(RECT))) == 0 || GetWindowRect(targetHwnd, out wr))
                {
                    capScreenRect = new Rectangle(wr.Left, wr.Top, Math.Max(64, wr.Right - wr.Left), Math.Max(64, wr.Bottom - wr.Top));
                }
            }
        }
        else if (mode == "region" || mode == "freeform")
        {
            int rx = spec != null ? spec.X : monBounds.Left;
            int ry = spec != null ? spec.Y : monBounds.Top;
            int rw = spec != null && spec.Width >= 64 ? spec.Width : Math.Max(320, monBounds.Width * 2 / 3);
            int rh = spec != null && spec.Height >= 64 ? spec.Height : Math.Max(240, monBounds.Height * 2 / 3);
            capScreenRect = Rectangle.Intersect(virt, new Rectangle(rx, ry, Math.Max(64, rw), Math.Max(64, rh)));
            if (capScreenRect.Width < 64 || capScreenRect.Height < 64)
            {
                capScreenRect = new Rectangle(
                    monBounds.Left + monBounds.Width / 6,
                    monBounds.Top + monBounds.Height / 6,
                    Math.Max(128, monBounds.Width * 2 / 3),
                    Math.Max(128, monBounds.Height * 2 / 3));
            }
        }

        int srcW = MakeEven(capScreenRect.Width, 64, 7680);
        int srcH = MakeEven(capScreenRect.Height, 64, 4320);

        byte[] freeformMask = null;
        if (spec != null && !string.IsNullOrEmpty(spec.MaskPath) && File.Exists(spec.MaskPath))
        {
            try
            {
                byte[] rawMask = File.ReadAllBytes(spec.MaskPath);
                if (rawMask.Length == srcW * srcH) freeformMask = rawMask;
            }
            catch { }
        }

        double zScale = (spec != null && spec.ZoomScale >= 1.2) ? Math.Min(4.0, spec.ZoomScale) : 2.0;
        string zMode = (spec != null && !string.IsNullOrEmpty(spec.ZoomMode)) ? spec.ZoomMode : "off";
        string zSpeed = (spec != null && !string.IsNullOrEmpty(spec.ZoomSpeed)) ? spec.ZoomSpeed : "balanced";

        return new ActiveSceneRuntime
        {
            Id = (spec != null && !string.IsNullOrEmpty(spec.Id)) ? spec.Id : "scene-1",
            Name = (spec != null && !string.IsNullOrEmpty(spec.Name)) ? spec.Name : "Scene 1",
            Mode = mode,
            DisplayIdx = disp,
            MonBounds = monBounds,
            CapScreenRect = capScreenRect,
            TargetHwnd = targetHwnd,
            SrcW = srcW,
            SrcH = srcH,
            FreeformMask = freeformMask,
            ZoomCtrl = new ZoomToMouseController(zMode, zScale, zSpeed)
        };
    }

    private static unsafe void GrabOneDibFrameIntoTriple(ActiveSceneRuntime sc, bool drawMouse, TripleFrameBuffer tripleBuf)
    {
        if (sc == null || tripleBuf == null) return;
        IntPtr deskHwnd = GetDesktopWindow();
        IntPtr deskDc = GetWindowDC(deskHwnd);
        IntPtr memDc = CreateCompatibleDC(deskDc);
        var bmi = new BITMAPINFO();
        bmi.bmiHeader.biSize = (uint)Marshal.SizeOf(typeof(BITMAPINFOHEADER));
        bmi.bmiHeader.biWidth = sc.SrcW;
        bmi.bmiHeader.biHeight = -sc.SrcH;
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        IntPtr dibBits;
        IntPtr hDib = CreateDIBSection(deskDc, ref bmi, 0, out dibBits, IntPtr.Zero, 0);
        IntPtr oldObj = SelectObject(memDc, hDib);
        try
        {
            Rectangle liveRect = sc.CapScreenRect;
            bool capturedWin = false;
            if (sc.Mode == "window" && sc.TargetHwnd != IntPtr.Zero && IsWindow(sc.TargetHwnd))
            {
                RECT wr;
                if (DwmGetWindowAttribute(sc.TargetHwnd, 9, out wr, Marshal.SizeOf(typeof(RECT))) == 0)
                {
                    liveRect = new Rectangle(wr.Left, wr.Top, Math.Max(64, wr.Right - wr.Left), Math.Max(64, wr.Bottom - wr.Top));
                }
                capturedWin = PrintWindow(sc.TargetHwnd, memDc, 2);
            }
            if (!capturedWin)
            {
                BitBlt(memDc, 0, 0, sc.SrcW, sc.SrcH, deskDc, liveRect.Left, liveRect.Top, 0x00CC0020 | 0x40000000);
            }
            if (drawMouse)
            {
                DrawWindowsCursorOnDc(memDc, liveRect.Left, liveRect.Top, 1.0, 1.0);
            }
            byte[] writeSlot = tripleBuf.AcquireWriteBuffer(sc.SrcW, sc.SrcH);
            CopyTopDownFrameRaw((byte*)dibBits, sc.SrcW * 4, sc.SrcW, sc.SrcH, writeSlot);
            tripleBuf.PublishWriteBuffer();
        }
        finally
        {
            SelectObject(memDc, oldObj);
            DeleteObject(hDib);
            DeleteDC(memDc);
            ReleaseDC(deskHwnd, deskDc);
        }
    }

    private static void SplitCommandVerbAndArg(string rawLine, out string verbUpper, out string rawArg)
    {
        verbUpper = "";
        rawArg = "";
        if (string.IsNullOrEmpty(rawLine)) return;
        string trimmed = rawLine.Trim();
        int sp = trimmed.IndexOf(' ');
        if (sp < 0)
        {
            verbUpper = trimmed.ToUpperInvariant();
        }
        else
        {
            verbUpper = trimmed.Substring(0, sp).ToUpperInvariant();
            rawArg = trimmed.Substring(sp + 1).Trim();
        }
    }

    private static int RunRecord(Dictionary<string, string> opts)
    {
        EnablePerMonitorDpi();
        try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.AboveNormal; } catch { }
        timeBeginPeriod(1);

        string outPath = opts.ContainsKey("out") ? opts["out"] : "";
        if (string.IsNullOrEmpty(outPath))
        {
            Console.Error.WriteLine("Missing --out path");
            return 2;
        }
        Directory.CreateDirectory(Path.GetDirectoryName(outPath) ?? ".");

        int fps = Math.Max(12, Math.Min(60, ParseInt(opts, "fps", 60)));
        int reqHeight = Math.Max(0, ParseInt(opts, "height", 0));
        int bitrate = Math.Max(2000000, Math.Min(40000000, ParseInt(opts, "bitrate", fps >= 60 ? 12000000 : 8000000)));
        bool drawMouse = !opts.ContainsKey("cursor") || opts["cursor"] != "0";
        string audioMode = opts.ContainsKey("audio") ? opts["audio"] : "both";
        float micGain = ParseFloat(opts, "mic-gain", 1.0f);
        float sysGain = ParseFloat(opts, "sys-gain", 1.0f);

        bool wantPreviewOnStart = opts.ContainsKey("preview") && opts["preview"] == "1";
        bool showPreviewInRecord = opts.ContainsKey("preview-in-record") && opts["preview-in-record"] == "1";
        Rectangle? initialPreviewBounds = opts.ContainsKey("preview-bounds") ? ParsePreviewBounds(opts["preview-bounds"]) : null;

        List<StudioSceneSpec> scenesList = BuildInitialScenesFromOpts(opts);
        string requestedSceneId = opts.ContainsKey("active-scene") ? opts["active-scene"] : "";
        StudioSceneSpec initialSpec = scenesList[0];
        if (!string.IsNullOrEmpty(requestedSceneId))
        {
            foreach (var s in scenesList)
            {
                if (s.Id == requestedSceneId) { initialSpec = s; break; }
            }
        }

        ActiveSceneRuntime activeScene = ResolveSceneRuntime(initialSpec);

        int outW = activeScene.SrcW;
        int outH = activeScene.SrcH;
        if (scenesList.Count > 1)
        {
            Screen primary = Screen.PrimaryScreen ?? (Screen.AllScreens.Length > 0 ? Screen.AllScreens[0] : null);
            Rectangle baseMon = primary != null ? primary.Bounds : activeScene.MonBounds;
            outW = MakeEven(baseMon.Width, 64, 7680);
            outH = MakeEven(baseMon.Height, 64, 4320);
            if (reqHeight > 0 && outH > reqHeight)
            {
                double ratio = (double)reqHeight / outH;
                outH = MakeEven(reqHeight, 64, 4320);
                outW = MakeEven((int)Math.Round(outW * ratio), 64, 7680);
            }
        }
        else if (reqHeight > 0 && outH > reqHeight && activeScene.Mode != "region" && activeScene.Mode != "freeform")
        {
            double ratio = (double)reqHeight / outH;
            outH = MakeEven(reqHeight, 64, 4320);
            outW = MakeEven((int)Math.Round(outW * ratio), 64, 7680);
        }

        var tripleBuf = new TripleFrameBuffer(activeScene.SrcW, activeScene.SrcH);
        bool running = true;
        bool paused = false;
        long pauseStartedQpc = 0;
        long totalPausedQpc = 0;
        object stateLock = new object();

        int frameBytesLen = outW * outH * 4;
        byte[] lastRenderedBottomUp = new byte[frameBytesLen];
        byte[] crossfadePrevBottomUp = new byte[frameBytesLen];
        long crossfadeStartQpc = 0;
        const double crossfadeDurSec = 0.18;

        bool wgcActive = false;
        string backendLabel = "High-Speed DWM + Hardware H.264";
        IntPtr d3dDev = IntPtr.Zero, d3dCtx = IntPtr.Zero, dxgiDev = IntPtr.Zero, winrtDevPtr = IntPtr.Zero, stagingTex = IntPtr.Zero;
        IDirect3DDevice winrtDevice = null;
        uint stagingW = 0, stagingH = 0;
        Direct3D11CaptureFramePool wgcPool = null;
        GraphicsCaptureSession wgcSession = null;
        object d3dLock = new object();
        CreateTexture2DDel createTex = null;
        CopySubresourceRegionDel copyRegion = null;
        MapDel mapFn = null;
        UnmapDel unmapFn = null;
        Guid iidTex2D = new Guid("6f15aaf2-d208-4e89-9ab4-489535d34f9c");

        try
        {
            if (GraphicsCaptureSession.IsSupported())
            {
                int fl;
                if (D3D11CreateDevice(IntPtr.Zero, 1, IntPtr.Zero, 0x20, IntPtr.Zero, 0, 7, out d3dDev, out fl, out d3dCtx) == 0)
                {
                    Guid iidDxgi = new Guid("54ec77fa-1377-44e6-8c32-88fd5f44c84c");
                    Marshal.QueryInterface(d3dDev, ref iidDxgi, out dxgiDev);
                    CreateDirect3D11DeviceFromDXGIDevice(dxgiDev, out winrtDevPtr);
                    winrtDevice = (IDirect3DDevice)Marshal.GetObjectForIUnknown(winrtDevPtr);
                    createTex = GetVtbl<CreateTexture2DDel>(d3dDev, 5);
                    copyRegion = GetVtbl<CopySubresourceRegionDel>(d3dCtx, 46);
                    mapFn = GetVtbl<MapDel>(d3dCtx, 14);
                    unmapFn = GetVtbl<UnmapDel>(d3dCtx, 15);
                }
            }
        }
        catch { winrtDevice = null; }

        Func<ActiveSceneRuntime, bool> rebuildWgcForScene = (sc) =>
        {
            if (winrtDevice == null || sc == null) return false;
            lock (d3dLock)
            {
                try { if (wgcSession != null) wgcSession.Dispose(); } catch { }
                try { if (wgcPool != null) wgcPool.Dispose(); } catch { }
                wgcSession = null;
                wgcPool = null;

                try
                {
                    var interop = (IGraphicsCaptureItemInterop)System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeMarshal.GetActivationFactory(typeof(GraphicsCaptureItem));
                    Guid iidItem = new Guid("79c3f95b-31f7-4ec2-a464-632ef5d30760");
                    IntPtr itemPtr = IntPtr.Zero;

                    bool capturingSingleWindow = (sc.Mode == "window" && sc.TargetHwnd != IntPtr.Zero && IsWindow(sc.TargetHwnd));
                    Rectangle wgcOriginBounds = sc.MonBounds;
                    Screen[] allScreens = Screen.AllScreens;

                    if (capturingSingleWindow)
                    {
                        interop.CreateForWindow(sc.TargetHwnd, ref iidItem, out itemPtr);
                    }
                    if (itemPtr == IntPtr.Zero)
                    {
                        capturingSingleWindow = false;
                        POINT centerPt = new POINT
                        {
                            X = sc.CapScreenRect.Left + sc.CapScreenRect.Width / 2,
                            Y = sc.CapScreenRect.Top + sc.CapScreenRect.Height / 2
                        };
                        foreach (var scr in allScreens)
                        {
                            if (scr.Bounds.Contains(centerPt.X, centerPt.Y))
                            {
                                wgcOriginBounds = scr.Bounds;
                                break;
                            }
                        }
                        IntPtr hmon = MonitorFromPoint(centerPt, 2);
                        interop.CreateForMonitor(hmon, ref iidItem, out itemPtr);
                    }

                    if (itemPtr == IntPtr.Zero) return false;

                    var item = (GraphicsCaptureItem)Marshal.GetObjectForIUnknown(itemPtr);
                    Marshal.Release(itemPtr);

                    int relX = capturingSingleWindow ? 0 : Math.Max(0, sc.CapScreenRect.Left - wgcOriginBounds.Left);
                    int relY = capturingSingleWindow ? 0 : Math.Max(0, sc.CapScreenRect.Top - wgcOriginBounds.Top);
                    int capSrcW = sc.SrcW;
                    int capSrcH = sc.SrcH;

                    var pool = Direct3D11CaptureFramePool.CreateFreeThreaded(
                        winrtDevice, DirectXPixelFormat.B8G8R8A8UIntNormalized, 2, item.Size);
                    var session = pool.CreateCaptureSession(item);

                    try { session.IsCursorCaptureEnabled = drawMouse; } catch { }
                    try
                    {
                        var borderProp = typeof(GraphicsCaptureSession).GetProperty("IsBorderRequired");
                        if (borderProp != null) borderProp.SetValue(session, false, null);
                    }
                    catch { }

                    pool.FrameArrived += (sender, args) =>
                    {
                        if (!running || paused || sender != wgcPool)
                        {
                            try { using (var skipped = sender.TryGetNextFrame()) { } } catch { }
                            return;
                        }
                        try
                        {
                            using (var frame = sender.TryGetNextFrame())
                            {
                                if (frame == null) return;
                                var access = (IDirect3DDxgiInterfaceAccess)frame.Surface;
                                IntPtr surfTex;
                                if (access.GetInterface(ref iidTex2D, out surfTex) != 0 || surfTex == IntPtr.Zero) return;
                                try
                                {
                                    lock (d3dLock)
                                    {
                                        if (sender != wgcPool) return;
                                        D3D11_TEXTURE2D_DESC texDesc;
                                        GetVtbl<GetDescDel>(surfTex, 10)(surfTex, out texDesc);
                                        uint cx = (uint)Math.Max(0, Math.Min((int)texDesc.Width - 2, relX));
                                        uint cy = (uint)Math.Max(0, Math.Min((int)texDesc.Height - 2, relY));
                                        uint cw = (uint)Math.Max(2, Math.Min((int)(texDesc.Width - cx), capSrcW));
                                        uint ch = (uint)Math.Max(2, Math.Min((int)(texDesc.Height - cy), capSrcH));

                                        if (stagingTex == IntPtr.Zero || stagingW != cw || stagingH != ch)
                                        {
                                            if (stagingTex != IntPtr.Zero) { Marshal.Release(stagingTex); stagingTex = IntPtr.Zero; }
                                            var sd = new D3D11_TEXTURE2D_DESC
                                            {
                                                Width = cw,
                                                Height = ch,
                                                MipLevels = 1,
                                                ArraySize = 1,
                                                Format = 87,
                                                SampleCount = 1,
                                                Usage = 3,
                                                CPUAccessFlags = 0x20000
                                            };
                                            if (createTex(d3dDev, ref sd, IntPtr.Zero, out stagingTex) != 0) return;
                                            stagingW = cw;
                                            stagingH = ch;
                                        }

                                        var box = new D3D11_BOX { left = cx, top = cy, front = 0, right = cx + cw, bottom = cy + ch, back = 1 };
                                        copyRegion(d3dCtx, stagingTex, 0, 0, 0, 0, surfTex, 0, ref box);

                                        D3D11_MAPPED_SUBRESOURCE mapped;
                                        if (mapFn(d3dCtx, stagingTex, 0, 1, 0, out mapped) == 0)
                                        {
                                            try
                                            {
                                                byte[] writeSlot = tripleBuf.AcquireWriteBuffer(capSrcW, capSrcH);
                                                unsafe
                                                {
                                                    if ((int)cw == capSrcW && (int)ch == capSrcH)
                                                    {
                                                        CopyTopDownFrameRaw((byte*)mapped.pData, (int)mapped.RowPitch, capSrcW, capSrcH, writeSlot);
                                                    }
                                                    else
                                                    {
                                                        fixed (byte* dstPtrRaw = writeSlot)
                                                        {
                                                            for (int y = 0; y < capSrcH; y++)
                                                            {
                                                                int sy = (y * (int)ch) / capSrcH;
                                                                uint* sr = (uint*)((byte*)mapped.pData + sy * (int)mapped.RowPitch);
                                                                uint* dr = (uint*)(dstPtrRaw + y * capSrcW * 4);
                                                                for (int x = 0; x < capSrcW; x++)
                                                                {
                                                                    dr[x] = sr[(x * (int)cw) / capSrcW];
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                                tripleBuf.PublishWriteBuffer();
                                            }
                                            finally
                                            {
                                                unmapFn(d3dCtx, stagingTex, 0);
                                            }
                                        }
                                    }
                                }
                                finally
                                {
                                    Marshal.Release(surfTex);
                                }
                            }
                        }
                        catch { }
                    };

                    wgcPool = pool;
                    wgcSession = session;
                    wgcSession.StartCapture();
                    return true;
                }
                catch
                {
                    try { if (wgcSession != null) wgcSession.Dispose(); } catch { }
                    try { if (wgcPool != null) wgcPool.Dispose(); } catch { }
                    wgcSession = null;
                    wgcPool = null;
                    return false;
                }
            }
        };

        var previewHost = new FloatingStudioPreviewHost();

        Action<string> switchToScene = (targetSceneId) =>
        {
            if (string.IsNullOrEmpty(targetSceneId)) return;
            StudioSceneSpec nextSpec = null;
            List<StudioSceneSpec> snapshotScenes;
            lock (stateLock)
            {
                snapshotScenes = new List<StudioSceneSpec>(scenesList);
                foreach (var s in scenesList)
                {
                    if (s.Id == targetSceneId) { nextSpec = s; break; }
                }
            }
            if (nextSpec == null) return;

            ActiveSceneRuntime nextRuntime = ResolveSceneRuntime(nextSpec);
            GrabOneDibFrameIntoTriple(nextRuntime, drawMouse, tripleBuf);

            lock (stateLock)
            {
                Buffer.BlockCopy(lastRenderedBottomUp, 0, crossfadePrevBottomUp, 0, frameBytesLen);
                crossfadeStartQpc = Stopwatch.GetTimestamp();
                activeScene = nextRuntime;
            }

            if (winrtDevice != null)
            {
                wgcActive = rebuildWgcForScene(nextRuntime);
            }
            previewHost.UpdateScenes(snapshotScenes, nextRuntime.Id);
            EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                "{{\"event\":\"sceneChanged\",\"sceneId\":\"{0}\",\"sceneName\":\"{1}\"}}",
                JsonEscape(nextRuntime.Id), JsonEscape(nextRuntime.Name)));
        };

        Action<Rectangle?> openFloatingPreview = (overrideBounds) =>
        {
            if (previewHost.IsOpen) return;
            List<StudioSceneSpec> snapScenes;
            string curId;
            bool curVis;
            lock (stateLock)
            {
                snapScenes = new List<StudioSceneSpec>(scenesList);
                curId = activeScene.Id;
                curVis = showPreviewInRecord;
            }
            previewHost.Open(
                true,
                snapScenes,
                curId,
                curVis,
                overrideBounds ?? initialPreviewBounds,
                (selectedSceneId) => switchToScene(selectedSceneId),
                (vis) =>
                {
                    lock (stateLock) { showPreviewInRecord = vis; }
                    EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                        "{{\"event\":\"previewCaptureChanged\",\"showInRecord\":{0}}}",
                        vis ? "true" : "false"));
                },
                (transportAct) =>
                {
                    if (transportAct == "zoom")
                    {
                        bool zNow;
                        lock (stateLock)
                        {
                            activeScene.ZoomCtrl.SetManualLatch(null);
                            zNow = activeScene.ZoomCtrl.IsZoomed;
                        }
                        EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                            "{{\"event\":\"zoomChanged\",\"active\":{0}}}", zNow ? "true" : "false"));
                    }
                    else if (transportAct == "pause")
                    {
                        bool pNow;
                        lock (stateLock)
                        {
                            if (!paused)
                            {
                                paused = true;
                                pauseStartedQpc = Stopwatch.GetTimestamp();
                            }
                            else
                            {
                                totalPausedQpc += Math.Max(0, Stopwatch.GetTimestamp() - pauseStartedQpc);
                                paused = false;
                            }
                            pNow = paused;
                        }
                        EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                            "{{\"event\":\"pauseChanged\",\"paused\":{0}}}", pNow ? "true" : "false"));
                    }
                    else if (transportAct == "stop")
                    {
                        EmitJsonLine("{\"event\":\"stopRequested\"}");
                        running = false;
                    }
                },
                (closedBounds) =>
                {
                    EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                        "{{\"event\":\"previewClosed\",\"x\":{0},\"y\":{1},\"width\":{2},\"height\":{3}}}",
                        closedBounds.X, closedBounds.Y, closedBounds.Width, closedBounds.Height));
                });
        };

        if (wantPreviewOnStart)
        {
            openFloatingPreview(initialPreviewBounds);
        }

        GrabOneDibFrameIntoTriple(activeScene, drawMouse, tripleBuf);
        if (winrtDevice != null)
        {
            wgcActive = rebuildWgcForScene(activeScene);
            if (wgcActive) backendLabel = "WGC D3D11 GPU + Hardware H.264";
        }

        var dibProducerThread = new Thread(() =>
        {
            IntPtr deskHwnd = GetDesktopWindow();
            IntPtr deskDc = GetWindowDC(deskHwnd);
            IntPtr memDc = CreateCompatibleDC(deskDc);
            IntPtr hDib = IntPtr.Zero;
            IntPtr oldObj = IntPtr.Zero;
            IntPtr dibBits = IntPtr.Zero;
            int curDibW = 0, curDibH = 0;

            uint mmTask;
            IntPtr mmHandle = AvSetMmThreadCharacteristics("Pro Audio", out mmTask);
            long intervalTicks = Stopwatch.Frequency / fps;
            long nextTick = Stopwatch.GetTimestamp();
            try
            {
                while (running)
                {
                    if (paused || wgcActive)
                    {
                        Thread.Sleep(25);
                        nextTick = Stopwatch.GetTimestamp();
                        continue;
                    }

                    ActiveSceneRuntime sc;
                    lock (stateLock) { sc = activeScene; }

                    if (hDib == IntPtr.Zero || curDibW != sc.SrcW || curDibH != sc.SrcH)
                    {
                        if (hDib != IntPtr.Zero)
                        {
                            SelectObject(memDc, oldObj);
                            DeleteObject(hDib);
                            hDib = IntPtr.Zero;
                        }
                        var bmi = new BITMAPINFO();
                        bmi.bmiHeader.biSize = (uint)Marshal.SizeOf(typeof(BITMAPINFOHEADER));
                        bmi.bmiHeader.biWidth = sc.SrcW;
                        bmi.bmiHeader.biHeight = -sc.SrcH;
                        bmi.bmiHeader.biPlanes = 1;
                        bmi.bmiHeader.biBitCount = 32;
                        hDib = CreateDIBSection(deskDc, ref bmi, 0, out dibBits, IntPtr.Zero, 0);
                        oldObj = SelectObject(memDc, hDib);
                        curDibW = sc.SrcW;
                        curDibH = sc.SrcH;
                    }

                    unsafe
                    {
                        Rectangle liveRect = sc.CapScreenRect;
                        bool capturedWin = false;
                        if (sc.Mode == "window" && sc.TargetHwnd != IntPtr.Zero && IsWindow(sc.TargetHwnd))
                        {
                            RECT wr;
                            if (DwmGetWindowAttribute(sc.TargetHwnd, 9, out wr, Marshal.SizeOf(typeof(RECT))) == 0)
                            {
                                liveRect = new Rectangle(wr.Left, wr.Top, Math.Max(64, wr.Right - wr.Left), Math.Max(64, wr.Bottom - wr.Top));
                            }
                            capturedWin = PrintWindow(sc.TargetHwnd, memDc, 2);
                        }
                        if (!capturedWin)
                        {
                            BitBlt(memDc, 0, 0, curDibW, curDibH, deskDc, liveRect.Left, liveRect.Top, 0x00CC0020 | 0x40000000);
                        }
                        if (drawMouse)
                        {
                            DrawWindowsCursorOnDc(memDc, liveRect.Left, liveRect.Top, 1.0, 1.0);
                        }
                        byte[] writeSlot = tripleBuf.AcquireWriteBuffer(curDibW, curDibH);
                        CopyTopDownFrameRaw((byte*)dibBits, curDibW * 4, curDibW, curDibH, writeSlot);
                        tripleBuf.PublishWriteBuffer();
                    }

                    nextTick += intervalTicks;
                    long now = Stopwatch.GetTimestamp();
                    if (nextTick > now)
                    {
                        int waitMs = (int)(((nextTick - now) * 1000) / Stopwatch.Frequency);
                        if (waitMs > 1) Thread.Sleep(waitMs - 1);
                    }
                    else if (now - nextTick > intervalTicks * 3)
                    {
                        nextTick = now;
                    }
                }
            }
            finally
            {
                if (mmHandle != IntPtr.Zero) AvRevertMmThreadCharacteristics(mmHandle);
                if (hDib != IntPtr.Zero)
                {
                    SelectObject(memDc, oldObj);
                    DeleteObject(hDib);
                }
                DeleteDC(memDc);
                ReleaseDC(deskHwnd, deskDc);
            }
        }) { IsBackground = true, Priority = ThreadPriority.AboveNormal, Name = "AikuDibCapture" };
        dibProducerThread.Start();

        var stdinThread = new Thread(() =>
        {
            try
            {
                string line;
                while ((line = Console.ReadLine()) != null)
                {
                    string cmd, arg;
                    SplitCommandVerbAndArg(line, out cmd, out arg);
                    if (cmd == "PAUSE")
                    {
                        lock (stateLock)
                        {
                            if (!paused)
                            {
                                paused = true;
                                pauseStartedQpc = Stopwatch.GetTimestamp();
                            }
                        }
                    }
                    else if (cmd == "RESUME")
                    {
                        lock (stateLock)
                        {
                            if (paused)
                            {
                                totalPausedQpc += Math.Max(0, Stopwatch.GetTimestamp() - pauseStartedQpc);
                                paused = false;
                            }
                        }
                    }
                    else if (cmd == "ZOOM_TOGGLE")
                    {
                        lock (stateLock) { activeScene.ZoomCtrl.SetManualLatch(null); }
                    }
                    else if (cmd == "ZOOM_ON")
                    {
                        lock (stateLock) { activeScene.ZoomCtrl.SetManualLatch(true); }
                    }
                    else if (cmd == "ZOOM_OFF")
                    {
                        lock (stateLock) { activeScene.ZoomCtrl.SetManualLatch(false); }
                    }
                    else if (cmd == "SCENES")
                    {
                        var updated = ParseScenesFromBase64(arg);
                        if (updated != null && updated.Count > 0)
                        {
                            string curId;
                            lock (stateLock)
                            {
                                scenesList = updated;
                                curId = activeScene.Id;
                            }
                            previewHost.UpdateScenes(updated, curId);
                        }
                    }
                    else if (cmd == "SCENE_SELECT")
                    {
                        switchToScene(arg);
                    }
                    else if (cmd == "PREVIEW_OPEN")
                    {
                        openFloatingPreview(ParsePreviewBounds(arg));
                    }
                    else if (cmd == "PREVIEW_CLOSE")
                    {
                        previewHost.Close();
                    }
                    else if (cmd == "PREVIEW_CAPTURE")
                    {
                        bool vis = arg == "1" || string.Equals(arg, "true", StringComparison.OrdinalIgnoreCase);
                        lock (stateLock) { showPreviewInRecord = vis; }
                        previewHost.SetShowInRecord(vis);
                        EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                            "{{\"event\":\"previewCaptureChanged\",\"showInRecord\":{0}}}",
                            vis ? "true" : "false"));
                    }
                    else if (cmd == "STOP" || cmd == "Q" || cmd == "QUIT")
                    {
                        running = false;
                        break;
                    }
                }
            }
            catch { }
            running = false;
        }) { IsBackground = true, Name = "AikuStdinControl" };
        stdinThread.Start();

        // Setup Hardware Media Foundation IMFSinkWriter + Optional WASAPI Audio Mixer
        int exitCode = 0;
        long encodedFrames = 0;
        long activeDurationMs = 0;
        WasapiEndpointReader sysReader = null;
        WasapiEndpointReader micReader = null;

        MFStartup(MF_VERSION, 0);
        try
        {
            IMFAttributes sinkAttr;
            MFCreateAttributes(out sinkAttr, 3);
            Guid gHw = MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS;
            Guid gLl = MF_LOW_LATENCY;
            Guid gNoThr = MF_SINK_WRITER_DISABLE_THROTTLING;
            sinkAttr.SetUINT32(ref gHw, 1);
            sinkAttr.SetUINT32(ref gLl, 1);
            sinkAttr.SetUINT32(ref gNoThr, 1);

            IMFSinkWriter writer;
            int hr = MFCreateSinkWriterFromURL(outPath, IntPtr.Zero, sinkAttr, out writer);
            if (hr != 0)
            {
                throw new InvalidOperationException("MFCreateSinkWriterFromURL failed: 0x" + hr.ToString("X8"));
            }

            try
            {
                // Video Output Type (H.264 High/Main)
                IMFMediaType vOut;
                MFCreateMediaType(out vOut);
                Guid kMaj = MF_MT_MAJOR_TYPE, vVid = MFMediaType_Video, kSub = MF_MT_SUBTYPE, vH264 = MFVideoFormat_H264, vRgb = MFVideoFormat_RGB32;
                Guid kBr = MF_MT_AVG_BITRATE, kInter = MF_MT_INTERLACE_MODE, kSize = MF_MT_FRAME_SIZE, kFps = MF_MT_FRAME_RATE, kPar = MF_MT_PIXEL_ASPECT_RATIO, kProf = MF_MT_MPEG2_PROFILE;
                vOut.SetGUID(ref kMaj, ref vVid);
                vOut.SetGUID(ref kSub, ref vH264);
                vOut.SetUINT32(ref kBr, (uint)bitrate);
                vOut.SetUINT32(ref kInter, 2);
                vOut.SetUINT32(ref kProf, 77); // eAVEncH264VProfile_Main (100% compatible across all players & browsers)
                vOut.SetUINT64(ref kSize, Pack2U32((uint)outW, (uint)outH));
                vOut.SetUINT64(ref kFps, Pack2U32((uint)fps, 1));
                vOut.SetUINT64(ref kPar, Pack2U32(1, 1));

                uint videoStreamIdx;
                hr = writer.AddStream(vOut, out videoStreamIdx);
                if (hr != 0) throw new InvalidOperationException("AddStream Video failed: 0x" + hr.ToString("X8"));

                IMFMediaType vIn;
                MFCreateMediaType(out vIn);
                vIn.SetGUID(ref kMaj, ref vVid);
                vIn.SetGUID(ref kSub, ref vRgb);
                vIn.SetUINT32(ref kInter, 2);
                vIn.SetUINT64(ref kSize, Pack2U32((uint)outW, (uint)outH));
                vIn.SetUINT64(ref kFps, Pack2U32((uint)fps, 1));
                vIn.SetUINT64(ref kPar, Pack2U32(1, 1));
                hr = writer.SetInputMediaType(videoStreamIdx, vIn, null);
                if (hr != 0) throw new InvalidOperationException("SetInputMediaType Video failed: 0x" + hr.ToString("X8"));

                // Optional Audio Stream (WASAPI System Loopback + Microphone -> 48kHz Stereo AAC 192kbps)
                bool wantSys = (audioMode == "system" || audioMode == "both") && sysGain > 0.01f;
                bool wantMic = (audioMode == "mic" || audioMode == "both") && micGain > 0.01f;
                if (wantSys) sysReader = WasapiEndpointReader.TryOpen(true);
                if (wantMic) micReader = WasapiEndpointReader.TryOpen(false);

                bool hasAudioStream = (sysReader != null || micReader != null);
                uint audioStreamIdx = 0;
                if (hasAudioStream)
                {
                    IMFMediaType aOut;
                    MFCreateMediaType(out aOut);
                    Guid vAud = MFMediaType_Audio, vAac = MFAudioFormat_AAC, vPcm = MFAudioFormat_PCM;
                    Guid kCh = MF_MT_AUDIO_NUM_CHANNELS, kRate = MF_MT_AUDIO_SAMPLES_PER_SECOND, kBits = MF_MT_AUDIO_BITS_PER_SAMPLE, kAvg = MF_MT_AUDIO_AVG_BYTES_PER_SECOND, kAlign = MF_MT_AUDIO_BLOCK_ALIGNMENT;
                    aOut.SetGUID(ref kMaj, ref vAud);
                    aOut.SetGUID(ref kSub, ref vAac);
                    aOut.SetUINT32(ref kCh, 2);
                    aOut.SetUINT32(ref kRate, 48000);
                    aOut.SetUINT32(ref kBits, 16);
                    aOut.SetUINT32(ref kAvg, 24000); // 192 kbps
                    if (writer.AddStream(aOut, out audioStreamIdx) == 0)
                    {
                        IMFMediaType aIn;
                        MFCreateMediaType(out aIn);
                        aIn.SetGUID(ref kMaj, ref vAud);
                        aIn.SetGUID(ref kSub, ref vPcm);
                        aIn.SetUINT32(ref kCh, 2);
                        aIn.SetUINT32(ref kRate, 48000);
                        aIn.SetUINT32(ref kBits, 16);
                        aIn.SetUINT32(ref kAlign, 4);
                        aIn.SetUINT32(ref kAvg, 48000 * 4);
                        if (writer.SetInputMediaType(audioStreamIdx, aIn, null) != 0)
                        {
                            hasAudioStream = false;
                        }
                    }
                    else
                    {
                        hasAudioStream = false;
                    }
                }

                hr = writer.BeginWriting();
                if (hr != 0) throw new InvalidOperationException("BeginWriting failed: 0x" + hr.ToString("X8"));

                EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                    "{{\"event\":\"started\",\"backend\":\"{0}\",\"width\":{1},\"height\":{2},\"fps\":{3},\"audio\":{4},\"sysAudio\":{5},\"micAudio\":{6},\"zoomMode\":\"{7}\",\"zoomScale\":{8},\"activeSceneId\":\"{9}\",\"previewOpen\":{10},\"showPreviewInRecord\":{11}}}",
                    JsonEscape(backendLabel), outW, outH, fps,
                    hasAudioStream ? "true" : "false",
                    sysReader != null ? "true" : "false",
                    micReader != null ? "true" : "false",
                    JsonEscape(activeScene.ZoomCtrl.Mode),
                    activeScene.ZoomCtrl.MaxZoom.ToString("F2", CultureInfo.InvariantCulture),
                    JsonEscape(activeScene.Id),
                    previewHost.IsOpen ? "true" : "false",
                    showPreviewInRecord ? "true" : "false"));

                uint mmIdx;
                IntPtr mmH = AvSetMmThreadCharacteristics("Pro Audio", out mmIdx);
                long startQpc = Stopwatch.GetTimestamp();
                long prevStepQpc = startQpc;
                long frameDurationHns = 10000000L / fps;
                long frameStepQpc = Stopwatch.Frequency / fps;
                long nextFrameQpc = startQpc;
                long lastPreviewPushQpc = 0;
                long previewIntervalQpc = Stopwatch.Frequency / 25;
                int prevAltNumMask = 0;
                long audioSamplesWritten = 0;
                short[] sysBuf = new short[4800 * 2];
                short[] micBuf = new short[4800 * 2];
                byte[] mixedPcmBytes = new byte[4800 * 4];
                int[] x0Lut = new int[outW];
                int[] x1Lut = new int[outW];
                uint[] wxLut = new uint[outW];
                uint frameCb = (uint)(outW * outH * 4);

                try
                {
                    while (running)
                    {
                        bool altHeld = (GetAsyncKeyState(0x12) & 0x8000) != 0 &&
                                       (GetAsyncKeyState(0x11) & 0x8000) == 0 &&
                                       (GetAsyncKeyState(0x10) & 0x8000) == 0;
                        int curAltNumMask = 0;
                        if (altHeld)
                        {
                            for (int k = 0; k < 9; k++)
                            {
                                if ((GetAsyncKeyState(0x31 + k) & 0x8000) != 0)
                                {
                                    curAltNumMask |= (1 << k);
                                    if ((prevAltNumMask & (1 << k)) == 0)
                                    {
                                        string hotSceneId = null;
                                        lock (stateLock)
                                        {
                                            if (k < scenesList.Count) hotSceneId = scenesList[k].Id;
                                        }
                                        if (!string.IsNullOrEmpty(hotSceneId)) switchToScene(hotSceneId);
                                    }
                                }
                            }
                        }
                        prevAltNumMask = curAltNumMask;

                        bool isPausedNow;
                        long pausedOffset;
                        ActiveSceneRuntime curScene;
                        long cfStart;
                        lock (stateLock)
                        {
                            isPausedNow = paused;
                            pausedOffset = totalPausedQpc;
                            curScene = activeScene;
                            cfStart = crossfadeStartQpc;
                        }

                        if (isPausedNow)
                        {
                            if (sysReader != null) sysReader.DrainPackets(true);
                            if (micReader != null) micReader.DrainPackets(true);
                            if (previewHost.IsOpen && Stopwatch.GetTimestamp() - lastPreviewPushQpc >= previewIntervalQpc)
                            {
                                lastPreviewPushQpc = Stopwatch.GetTimestamp();
                                int pSecs = (int)(activeDurationMs / 1000L);
                                unsafe
                                {
                                    fixed (byte* pPrev = lastRenderedBottomUp)
                                    {
                                        previewHost.PushFrame(pPrev, outW, outH,
                                            string.Format("JEDA {0:00}:{1:00}", pSecs / 60, pSecs % 60),
                                            true, curScene.ZoomCtrl.IsZoomed);
                                    }
                                }
                            }
                            Thread.Sleep(20);
                            nextFrameQpc = Stopwatch.GetTimestamp();
                            prevStepQpc = nextFrameQpc;
                            continue;
                        }

                        long nowQpc = Stopwatch.GetTimestamp();
                        if (nowQpc < nextFrameQpc)
                        {
                            long remMs = ((nextFrameQpc - nowQpc) * 1000L) / Stopwatch.Frequency;
                            if (remMs > 2) Thread.Sleep((int)(remMs - 1));
                            else Thread.SpinWait(120);
                            continue;
                        }

                        double dtSec = Math.Max(1.0 / 240.0, (double)(nowQpc - prevStepQpc) / Stopwatch.Frequency);
                        prevStepQpc = nowQpc;

                        long timelineQpc = Math.Max(0, nowQpc - startQpc - pausedOffset);
                        long timelineHns = (timelineQpc * 10000000L) / Stopwatch.Frequency;
                        activeDurationMs = timelineHns / 10000L;

                        int frameSrcW, frameSrcH;
                        byte[] latestPixels = tripleBuf.AcquireLatestReadBuffer(out frameSrcW, out frameSrcH);

                        Rectangle liveCapBounds = curScene.CapScreenRect;
                        if (curScene.Mode == "window" && curScene.TargetHwnd != IntPtr.Zero && IsWindow(curScene.TargetHwnd))
                        {
                            RECT liveWr;
                            if (DwmGetWindowAttribute(curScene.TargetHwnd, 9, out liveWr, Marshal.SizeOf(typeof(RECT))) == 0)
                            {
                                liveCapBounds = new Rectangle(liveWr.Left, liveWr.Top, Math.Max(64, liveWr.Right - liveWr.Left), Math.Max(64, liveWr.Bottom - liveWr.Top));
                            }
                        }

                        double viewLeft, viewTop, viewW, viewH, clickRelX, clickRelY, clickProgress;
                        bool isZoomActiveNow;
                        lock (stateLock)
                        {
                            curScene.ZoomCtrl.Step(
                                dtSec,
                                nowQpc,
                                liveCapBounds,
                                frameSrcW,
                                frameSrcH,
                                out viewLeft,
                                out viewTop,
                                out viewW,
                                out viewH,
                                out clickRelX,
                                out clickRelY,
                                out clickProgress);
                            isZoomActiveNow = curScene.ZoomCtrl.IsZoomed;
                        }

                        IMFMediaBuffer vBuf;
                        if (MFCreateMemoryBuffer(frameCb, out vBuf) == 0)
                        {
                            IntPtr dstPtr; uint maxL, curL;
                            if (vBuf.Lock(out dstPtr, out maxL, out curL) == 0)
                            {
                                unsafe
                                {
                                    SampleViewportToBottomUpRgb32(
                                        latestPixels,
                                        frameSrcW,
                                        frameSrcH,
                                        viewLeft,
                                        viewTop,
                                        viewW,
                                        viewH,
                                        (byte*)dstPtr,
                                        outW,
                                        outH,
                                        curScene.FreeformMask,
                                        x0Lut,
                                        x1Lut,
                                        wxLut,
                                        clickRelX,
                                        clickRelY,
                                        clickProgress);

                                    if (cfStart > 0)
                                    {
                                        double cfElapsed = (double)(nowQpc - cfStart) / Stopwatch.Frequency;
                                        if (cfElapsed >= 0.0 && cfElapsed < crossfadeDurSec)
                                        {
                                            int w256 = (int)Math.Round((cfElapsed / crossfadeDurSec) * 256.0);
                                            BlendCrossfadeBottomUp((byte*)dstPtr, crossfadePrevBottomUp, frameBytesLen, w256);
                                        }
                                        else
                                        {
                                            lock (stateLock)
                                            {
                                                if (crossfadeStartQpc == cfStart) crossfadeStartQpc = 0;
                                            }
                                        }
                                    }

                                    fixed (byte* pLast = lastRenderedBottomUp)
                                    {
                                        Buffer.MemoryCopy((byte*)dstPtr, pLast, frameBytesLen, frameBytesLen);
                                    }

                                    if (previewHost.IsOpen && (nowQpc - lastPreviewPushQpc) >= previewIntervalQpc)
                                    {
                                        lastPreviewPushQpc = nowQpc;
                                        int secsTotal = (int)(activeDurationMs / 1000L);
                                        string badge = string.Format("REC {0:00}:{1:00}  ·  {2} FPS", secsTotal / 60, secsTotal % 60, fps);
                                        previewHost.PushFrame((byte*)dstPtr, outW, outH, badge, false, isZoomActiveNow);
                                    }
                                }
                                vBuf.Unlock();
                                vBuf.SetCurrentLength(frameCb);

                                IMFSample vSample;
                                if (MFCreateSample(out vSample) == 0)
                                {
                                    vSample.AddBuffer(vBuf);
                                    vSample.SetSampleTime(encodedFrames * frameDurationHns);
                                    vSample.SetSampleDuration(frameDurationHns);
                                    writer.WriteSample(videoStreamIdx, vSample);
                                    Marshal.ReleaseComObject(vSample);
                                    encodedFrames++;
                                }
                            }
                            Marshal.ReleaseComObject(vBuf);
                        }

                        if (hasAudioStream)
                        {
                            if (sysReader != null) sysReader.DrainPackets(false);
                            if (micReader != null) micReader.DrainPackets(false);

                            long targetAudioFrames = (encodedFrames * 48000L) / fps;
                            while (audioSamplesWritten + 960 <= targetAudioFrames)
                            {
                                const int chunkFrames = 960;
                                const int chunkSamples = chunkFrames * 2;
                                if (sysReader != null) sysReader.PopSamples(sysBuf, chunkSamples);
                                if (micReader != null) micReader.PopSamples(micBuf, chunkSamples);

                                for (int i = 0; i < chunkSamples; i++)
                                {
                                    float mixed = 0f;
                                    if (sysReader != null) mixed += sysBuf[i] * sysGain;
                                    if (micReader != null) mixed += micBuf[i] * micGain;
                                    int clamped = (int)Math.Round(mixed);
                                    if (clamped > 32767) clamped = 32767;
                                    else if (clamped < -32768) clamped = -32768;
                                    short s16 = (short)clamped;
                                    mixedPcmBytes[i * 2] = (byte)(s16 & 0xFF);
                                    mixedPcmBytes[i * 2 + 1] = (byte)((s16 >> 8) & 0xFF);
                                }

                                uint aBytes = chunkFrames * 4u;
                                IMFMediaBuffer aBuf;
                                if (MFCreateMemoryBuffer(aBytes, out aBuf) == 0)
                                {
                                    IntPtr ap; uint amax, acur;
                                    if (aBuf.Lock(out ap, out amax, out acur) == 0)
                                    {
                                        Marshal.Copy(mixedPcmBytes, 0, ap, (int)aBytes);
                                        aBuf.Unlock();
                                        aBuf.SetCurrentLength(aBytes);
                                        IMFSample aSample;
                                        if (MFCreateSample(out aSample) == 0)
                                        {
                                            aSample.AddBuffer(aBuf);
                                            long aTimeHns = (audioSamplesWritten * 10000000L) / 48000L;
                                            long aDurHns = (chunkFrames * 10000000L) / 48000L;
                                            aSample.SetSampleTime(aTimeHns);
                                            aSample.SetSampleDuration(aDurHns);
                                            writer.WriteSample(audioStreamIdx, aSample);
                                            Marshal.ReleaseComObject(aSample);
                                        }
                                    }
                                    Marshal.ReleaseComObject(aBuf);
                                }
                                audioSamplesWritten += chunkFrames;
                            }
                        }

                        nextFrameQpc += frameStepQpc;
                        if (nowQpc - nextFrameQpc > frameStepQpc * 4)
                        {
                            nextFrameQpc = nowQpc;
                        }
                    }
                }
                finally
                {
                    if (mmH != IntPtr.Zero) AvRevertMmThreadCharacteristics(mmH);
                }

                writer.Finalize_();
            }
            finally
            {
                Marshal.ReleaseComObject(writer);
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("RecordEngineError: " + ex.Message);
            exitCode = 1;
        }
        finally
        {
            running = false;
            bool wasPreviewOpen = previewHost.IsOpen;
            Rectangle finalPvBounds = previewHost.LastBounds ?? Rectangle.Empty;
            previewHost.Dispose();
            if (sysReader != null) sysReader.Dispose();
            if (micReader != null) micReader.Dispose();
            lock (d3dLock)
            {
                try { if (wgcSession != null) wgcSession.Dispose(); } catch { }
                try { if (wgcPool != null) wgcPool.Dispose(); } catch { }
                if (stagingTex != IntPtr.Zero) Marshal.Release(stagingTex);
                if (winrtDevPtr != IntPtr.Zero) Marshal.Release(winrtDevPtr);
                if (dxgiDev != IntPtr.Zero) Marshal.Release(dxgiDev);
                if (d3dCtx != IntPtr.Zero) Marshal.Release(d3dCtx);
                if (d3dDev != IntPtr.Zero) Marshal.Release(d3dDev);
            }
            if (dibProducerThread != null && dibProducerThread.IsAlive) dibProducerThread.Join(500);
            MFShutdown();
            timeEndPeriod(1);

            long sizeBytes = File.Exists(outPath) ? new FileInfo(outPath).Length : 0;
            EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                "{{\"event\":\"stopped\",\"saved\":{0},\"sizeBytes\":{1},\"frames\":{2},\"durationMs\":{3},\"backend\":\"{4}\",\"previewWasOpen\":{5},\"previewX\":{6},\"previewY\":{7},\"previewW\":{8},\"previewH\":{9}}}",
                sizeBytes > 256 ? "true" : "false",
                sizeBytes,
                encodedFrames,
                activeDurationMs,
                JsonEscape(backendLabel),
                wasPreviewOpen ? "true" : "false",
                finalPvBounds.X, finalPvBounds.Y, finalPvBounds.Width, finalPvBounds.Height));
        }

        return exitCode;
    }

    private static int RunPreview(Dictionary<string, string> opts)
    {
        EnablePerMonitorDpi();
        timeBeginPeriod(1);

        bool drawMouse = !opts.ContainsKey("cursor") || opts["cursor"] != "0";
        bool showPreviewInRecord = opts.ContainsKey("preview-in-record") && opts["preview-in-record"] == "1";
        Rectangle? initialBounds = opts.ContainsKey("preview-bounds") ? ParsePreviewBounds(opts["preview-bounds"]) : null;

        List<StudioSceneSpec> scenesList = BuildInitialScenesFromOpts(opts);
        string requestedSceneId = opts.ContainsKey("active-scene") ? opts["active-scene"] : "";
        StudioSceneSpec initialSpec = scenesList[0];
        if (!string.IsNullOrEmpty(requestedSceneId))
        {
            foreach (var s in scenesList)
            {
                if (s.Id == requestedSceneId) { initialSpec = s; break; }
            }
        }

        ActiveSceneRuntime activeScene = ResolveSceneRuntime(initialSpec);
        const int pvOutW = 960;
        const int pvOutH = 540;
        int pvBytes = pvOutW * pvOutH * 4;
        byte[] curBottomUp = new byte[pvBytes];
        byte[] prevBottomUp = new byte[pvBytes];
        long crossfadeStartQpc = 0;
        const double crossfadeDurSec = 0.18;

        var tripleBuf = new TripleFrameBuffer(activeScene.SrcW, activeScene.SrcH);
        bool running = true;
        object stateLock = new object();
        var previewHost = new FloatingStudioPreviewHost();

        Action<string> switchToScene = (targetSceneId) =>
        {
            if (string.IsNullOrEmpty(targetSceneId)) return;
            StudioSceneSpec nextSpec = null;
            List<StudioSceneSpec> snapScenes;
            lock (stateLock)
            {
                snapScenes = new List<StudioSceneSpec>(scenesList);
                foreach (var s in scenesList)
                {
                    if (s.Id == targetSceneId) { nextSpec = s; break; }
                }
            }
            if (nextSpec == null) return;

            ActiveSceneRuntime nextRuntime = ResolveSceneRuntime(nextSpec);
            lock (stateLock)
            {
                Buffer.BlockCopy(curBottomUp, 0, prevBottomUp, 0, pvBytes);
                crossfadeStartQpc = Stopwatch.GetTimestamp();
                activeScene = nextRuntime;
            }
            previewHost.UpdateScenes(snapScenes, nextRuntime.Id);
            EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                "{{\"event\":\"sceneChanged\",\"sceneId\":\"{0}\",\"sceneName\":\"{1}\"}}",
                JsonEscape(nextRuntime.Id), JsonEscape(nextRuntime.Name)));
        };

        previewHost.Open(
            false,
            scenesList,
            activeScene.Id,
            showPreviewInRecord,
            initialBounds,
            (selectedId) => switchToScene(selectedId),
            (vis) =>
            {
                lock (stateLock) { showPreviewInRecord = vis; }
                EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                    "{{\"event\":\"previewCaptureChanged\",\"showInRecord\":{0}}}",
                    vis ? "true" : "false"));
            },
            (transportAct) =>
            {
                if (transportAct == "start")
                {
                    Rectangle b = previewHost.LastBounds ?? Rectangle.Empty;
                    string curId;
                    bool vis;
                    lock (stateLock) { curId = activeScene.Id; vis = showPreviewInRecord; }
                    EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                        "{{\"event\":\"startRequested\",\"sceneId\":\"{0}\",\"showInRecord\":{1},\"x\":{2},\"y\":{3},\"width\":{4},\"height\":{5}}}",
                        JsonEscape(curId), vis ? "true" : "false", b.X, b.Y, b.Width, b.Height));
                }
            },
            (closedBounds) =>
            {
                EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                    "{{\"event\":\"previewClosed\",\"x\":{0},\"y\":{1},\"width\":{2},\"height\":{3}}}",
                    closedBounds.X, closedBounds.Y, closedBounds.Height > 0 ? closedBounds.Width : 0, closedBounds.Height));
                running = false;
            });

        var stdinThread = new Thread(() =>
        {
            try
            {
                string line;
                while ((line = Console.ReadLine()) != null)
                {
                    string cmd, arg;
                    SplitCommandVerbAndArg(line, out cmd, out arg);
                    if (cmd == "SCENES")
                    {
                        var updated = ParseScenesFromBase64(arg);
                        if (updated != null && updated.Count > 0)
                        {
                            string curId;
                            StudioSceneSpec refreshedActive = null;
                            lock (stateLock)
                            {
                                scenesList = updated;
                                curId = activeScene.Id;
                                foreach (var s in updated)
                                {
                                    if (s.Id == curId) { refreshedActive = s; break; }
                                }
                                if (refreshedActive == null) refreshedActive = updated[0];
                                activeScene = ResolveSceneRuntime(refreshedActive);
                                curId = activeScene.Id;
                            }
                            previewHost.UpdateScenes(updated, curId);
                        }
                    }
                    else if (cmd == "SCENE_SELECT")
                    {
                        switchToScene(arg);
                    }
                    else if (cmd == "PREVIEW_CAPTURE")
                    {
                        bool vis = arg == "1" || string.Equals(arg, "true", StringComparison.OrdinalIgnoreCase);
                        lock (stateLock) { showPreviewInRecord = vis; }
                        previewHost.SetShowInRecord(vis);
                        EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                            "{{\"event\":\"previewCaptureChanged\",\"showInRecord\":{0}}}",
                            vis ? "true" : "false"));
                    }
                    else if (cmd == "CLOSE" || cmd == "PREVIEW_CLOSE" || cmd == "STOP" || cmd == "QUIT" || cmd == "Q")
                    {
                        running = false;
                        break;
                    }
                }
            }
            catch { }
            running = false;
        }) { IsBackground = true, Name = "AikuPreviewStdin" };
        stdinThread.Start();

        EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
            "{{\"event\":\"started\",\"mode\":\"preview\",\"activeSceneId\":\"{0}\",\"showPreviewInRecord\":{1}}}",
            JsonEscape(activeScene.Id), showPreviewInRecord ? "true" : "false"));

        int[] x0Lut = new int[pvOutW];
        int[] x1Lut = new int[pvOutW];
        uint[] wxLut = new uint[pvOutW];
        long prevQpc = Stopwatch.GetTimestamp();
        int prevAltNumMask = 0;

        try
        {
            while (running && previewHost.IsOpen)
            {
                bool altHeld = (GetAsyncKeyState(0x12) & 0x8000) != 0 &&
                               (GetAsyncKeyState(0x11) & 0x8000) == 0 &&
                               (GetAsyncKeyState(0x10) & 0x8000) == 0;
                int curAltNumMask = 0;
                if (altHeld)
                {
                    for (int k = 0; k < 9; k++)
                    {
                        if ((GetAsyncKeyState(0x31 + k) & 0x8000) != 0)
                        {
                            curAltNumMask |= (1 << k);
                            if ((prevAltNumMask & (1 << k)) == 0)
                            {
                                string hotId = null;
                                lock (stateLock) { if (k < scenesList.Count) hotId = scenesList[k].Id; }
                                if (!string.IsNullOrEmpty(hotId)) switchToScene(hotId);
                            }
                        }
                    }
                }
                prevAltNumMask = curAltNumMask;

                long nowQpc = Stopwatch.GetTimestamp();
                double dt = Math.Max(0.01, (double)(nowQpc - prevQpc) / Stopwatch.Frequency);
                prevQpc = nowQpc;

                ActiveSceneRuntime sc;
                long cfStart;
                lock (stateLock)
                {
                    sc = activeScene;
                    cfStart = crossfadeStartQpc;
                }

                GrabOneDibFrameIntoTriple(sc, drawMouse, tripleBuf);
                int fW, fH;
                byte[] pixels = tripleBuf.AcquireLatestReadBuffer(out fW, out fH);

                Rectangle liveBounds = sc.CapScreenRect;
                if (sc.Mode == "window" && sc.TargetHwnd != IntPtr.Zero && IsWindow(sc.TargetHwnd))
                {
                    RECT wr;
                    if (DwmGetWindowAttribute(sc.TargetHwnd, 9, out wr, Marshal.SizeOf(typeof(RECT))) == 0)
                    {
                        liveBounds = new Rectangle(wr.Left, wr.Top, Math.Max(64, wr.Right - wr.Left), Math.Max(64, wr.Bottom - wr.Top));
                    }
                }

                double vL, vT, vW, vH, cX, cY, cP;
                bool zAct;
                lock (stateLock)
                {
                    sc.ZoomCtrl.Step(dt, nowQpc, liveBounds, fW, fH, out vL, out vT, out vW, out vH, out cX, out cY, out cP);
                    zAct = sc.ZoomCtrl.IsZoomed;
                }

                unsafe
                {
                    fixed (byte* dstBase = curBottomUp)
                    {
                        SampleViewportToBottomUpRgb32(
                            pixels, fW, fH, vL, vT, vW, vH,
                            dstBase, pvOutW, pvOutH, sc.FreeformMask,
                            x0Lut, x1Lut, wxLut, cX, cY, cP);

                        if (cfStart > 0)
                        {
                            double cfElapsed = (double)(nowQpc - cfStart) / Stopwatch.Frequency;
                            if (cfElapsed >= 0.0 && cfElapsed < crossfadeDurSec)
                            {
                                int w256 = (int)Math.Round((cfElapsed / crossfadeDurSec) * 256.0);
                                BlendCrossfadeBottomUp(dstBase, prevBottomUp, pvBytes, w256);
                            }
                            else
                            {
                                lock (stateLock) { if (crossfadeStartQpc == cfStart) crossfadeStartQpc = 0; }
                            }
                        }

                        previewHost.PushFrame(dstBase, pvOutW, pvOutH, "STUDIO PREVIEW · SIAP", false, zAct);
                    }
                }

                Thread.Sleep(38);
            }
        }
        finally
        {
            running = false;
            Rectangle b = previewHost.LastBounds ?? Rectangle.Empty;
            previewHost.Dispose();
            timeEndPeriod(1);
            EmitJsonLine(string.Format(CultureInfo.InvariantCulture,
                "{{\"event\":\"stopped\",\"mode\":\"preview\",\"previewX\":{0},\"previewY\":{1},\"previewW\":{2},\"previewH\":{3}}}",
                b.X, b.Y, b.Width, b.Height));
        }

        return 0;
    }

    // =========================================================================
    // 7. CLI ENTRYPOINT & ARGUMENT PARSER
    // =========================================================================
    private static Dictionary<string, string> ParseArgs(string[] args, int startIdx)
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (int i = startIdx; i < args.Length; i++)
        {
            string a = args[i];
            if (a.StartsWith("--") && a.Length > 2)
            {
                string key = a.Substring(2);
                if (i + 1 < args.Length && !args[i + 1].StartsWith("--"))
                {
                    map[key] = args[++i];
                }
                else
                {
                    map[key] = "1";
                }
            }
        }
        return map;
    }

    private static int ParseInt(Dictionary<string, string> m, string key, int def)
    {
        int v;
        return (m.ContainsKey(key) && int.TryParse(m[key], NumberStyles.Integer, CultureInfo.InvariantCulture, out v)) ? v : def;
    }

    private static long ParseLong(string raw, long def)
    {
        long v;
        return long.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out v) ? v : def;
    }

    private static float ParseFloat(Dictionary<string, string> m, string key, float def)
    {
        float v;
        return (m.ContainsKey(key) && float.TryParse(m[key], NumberStyles.Float, CultureInfo.InvariantCulture, out v)) ? v : def;
    }

    [MTAThread]
    private static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        if (args.Length == 0)
        {
            return RunProbe();
        }
        string sub = args[0].Trim().ToLowerInvariant();
        var opts = ParseArgs(args, 1);
        switch (sub)
        {
            case "probe":
                return RunProbe();
            case "pick":
                return RunInteractivePick(opts);
            case "snip":
                return RunDirectSnip(opts);
            case "record":
                return RunRecord(opts);
            case "preview":
                return RunPreview(opts);
            default:
                Console.Error.WriteLine("Unknown command: " + sub);
                return 2;
        }
    }
}
