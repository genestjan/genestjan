; MyMTV for Windows (Inno Setup 6). Built by .github/workflows/mymtv-windows.yml
; from the files in publish\. Installs for one person, so no administrator is needed.

#ifndef AppVersion
  #define AppVersion "1.4.1"
#endif

[Setup]
AppId={{B0C2A7E4-93D5-4C1B-8E6A-5F7D21C94A60}
AppName=MyMTV
AppVersion={#AppVersion}
AppPublisher=Genest Jan Ramirez
AppPublisherURL=https://genestjanramirez.com/mymtv/
DefaultDirName={autopf}\MyMTV
DisableProgramGroupPage=yes
DisableDirPage=yes
OutputDir=output
OutputBaseFilename=MyMTV-Setup
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\MyMTV.exe
PrivilegesRequired=lowest
; .NET Framework 4.8 is part of Windows from here on.
MinVersion=10.0.18362
AppMutex=MyMTV.Running
CloseApplications=yes
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "publish\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; Microsoft's own small installer for the WebView2 Runtime. Windows 11 has it already.
Source: "MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: NeedsWebView2

[Icons]
Name: "{autoprograms}\MyMTV"; Filename: "{app}\MyMTV.exe"
Name: "{autodesktop}\MyMTV"; Filename: "{app}\MyMTV.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Put a MyMTV picture on the desktop"

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Installing Microsoft WebView2..."; Check: NeedsWebView2
Filename: "{app}\MyMTV.exe"; Description: "Open MyMTV"; Flags: nowait postinstall skipifsilent

[Code]
// As Microsoft describes: the version is written here when the runtime is installed.
function Found(Root: Integer; Key: String): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(Root, Key + 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version)
    and (Version <> '') and (Version <> '0.0.0.0');
end;

function NeedsWebView2: Boolean;
begin
  Result := not (Found(HKLM, 'SOFTWARE\WOW6432Node\') or Found(HKLM, 'SOFTWARE\') or Found(HKCU, 'Software\'));
end;
