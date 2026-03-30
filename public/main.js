const { app, BrowserWindow, ipcMain, screen, desktopCapturer, nativeImage } = require('electron');
const path = require('path');
const { exec, spawn } = require('child_process');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  
  ipcMain.on('minimize-window', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.on('move-and-click', (event, x, y) => {
    const result = moveAndClick(x, y);
    console.log('Move and click result:', result);
  });

  ipcMain.on('move-mouse', (event, x, y) => {
    const result = setCursorPos(x, y);
    console.log('Move mouse result:', result);
  });

  ipcMain.on('do-click', () => {
    const result = doMouseClick();
    console.log('Click result:', result);
  });

  ipcMain.on('capture-screen', async (event) => {
    try {
      const result = await captureScreen();
      event.returnValue = result;
    } catch (err) {
      event.returnValue = { error: err.message };
    }
  });

  ipcMain.on('find-image-on-screen', async (event, targetImageData) => {
    try {
      const result = await findImageOnScreen(targetImageData);
      event.returnValue = result;
    } catch (err) {
      event.returnValue = { error: err.message };
    }
  });

  ipcMain.on('test-mouse', (event, x, y) => {
    console.log('Test mouse called with:', x, y);
    const tempDir = app.getPath('temp');
    const ps1File = path.join(tempDir, 'mouse_test.ps1');
    const content = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class Mouse {
    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, int dx, int dy, int cButtons, int dwExtraInfo);
    public const uint MOUSEEVENTF_LEFTDOWN = 0x02;
    public const uint MOUSEEVENTF_LEFTUP = 0x04;
}
"@
[Mouse]::SetCursorPos(${x}, ${y})
Start-Sleep -Milliseconds 100
[Mouse]::mouse_event([Mouse]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
Start-Sleep -Milliseconds 50
[Mouse]::mouse_event([Mouse]::MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
Write-Output "OK"
`;
    fs.writeFileSync(ps1File, content, 'utf8');
    exec(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`, (err, stdout, stderr) => {
      console.log('stdout:', stdout);
      console.log('stderr:', stderr);
      try { fs.unlinkSync(ps1File); } catch(e) {}
    });
  });
}

function setCursorPos(x, y) {
  const tempDir = app.getPath('temp');
  const ps1File = path.join(tempDir, 'cursor_' + Date.now() + '.ps1');
  const content = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MouseAPI {
    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);
}
"@
[MouseAPI]::SetCursorPos(${x}, ${y})
Write-Output "Moved to ${x},${y}"
`;
  fs.writeFileSync(ps1File, content, 'utf8');
  const result = execSync(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`);
  try { fs.unlinkSync(ps1File); } catch(e) {}
  return result;
}

function doMouseClick() {
  const tempDir = app.getPath('temp');
  const ps1File = path.join(tempDir, 'click_' + Date.now() + '.ps1');
  const content = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MouseClick {
    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, int dx, int dy, int cButtons, int dwExtraInfo);
    public const uint MOUSEEVENTF_LEFTDOWN = 0x02;
    public const uint MOUSEEVENTF_LEFTUP = 0x04;
}
"@
[MouseClick]::mouse_event([MouseClick]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
Start-Sleep -Milliseconds 50
[MouseClick]::mouse_event([MouseClick]::MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
Write-Output "Clicked"
`;
  fs.writeFileSync(ps1File, content, 'utf8');
  const result = execSync(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`);
  try { fs.unlinkSync(ps1File); } catch(e) {}
  return result;
}

function moveAndClick(x, y) {
  const tempDir = app.getPath('temp');
  const ps1File = path.join(tempDir, 'mac_' + Date.now() + '.ps1');
  const content = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MouseSim {
    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, int dx, int dy, int cButtons, int dwExtraInfo);
    public const uint MOUSEEVENTF_LEFTDOWN = 0x02;
    public const uint MOUSEEVENTF_LEFTUP = 0x04;
}
"@
[MouseSim]::SetCursorPos(${x}, ${y})
Start-Sleep -Milliseconds 200
[MouseSim]::mouse_event([MouseSim]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
Start-Sleep -Milliseconds 100
[MouseSim]::mouse_event([MouseSim]::MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
Write-Output "Done ${x},${y}"
`;
  fs.writeFileSync(ps1File, content, 'utf8');
  const result = execSync(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`);
  try { fs.unlinkSync(ps1File); } catch(e) {}
  return result;
}

function execSync(command) {
  const { execSync } = require('child_process');
  try {
    return execSync(command, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    return e.stdout || e.message;
  }
}

function captureScreen() {
  return new Promise((resolve, reject) => {
    const tempFile = path.join(app.getPath('temp'), 'screenshot_' + Date.now() + '.png');
    const ps1File = path.join(app.getPath('temp'), 'capture_' + Date.now() + '.ps1');
    const content = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$screen = [System.Windows.Forms.Screen]::PrimaryScreen
$bitmap = New-Object System.Windows.Forms.Bitmap($screen.Bounds.Width, $screen.Bounds.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($screen.Bounds.X, $screen.Bounds.Y, 0, 0, $screen.Bounds.Size)
$bitmap.Save('${tempFile.replace(/\\/g, '\\\\')}', [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$bitmap.Dispose()
Write-Output '${tempFile}'
`;
    fs.writeFileSync(ps1File, content, 'utf8');
    exec(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`, (err, stdout) => {
      try { fs.unlinkSync(ps1File); } catch(e) {}
      if (err) {
        reject(new Error('Screen capture failed: ' + err.message));
        return;
      }
      const filePath = stdout.trim();
      if (fs.existsSync(filePath)) {
        const data = fs.readFileSync(filePath);
        fs.unlinkSync(filePath);
        resolve({
          width: screen.getPrimaryDisplay().workAreaSize.width,
          height: screen.getPrimaryDisplay().workAreaSize.height,
          data: 'data:image/png;base64,' + data.toString('base64')
        });
      } else {
        reject(new Error('Screenshot file not found'));
      }
    });
  });
}

function findImageOnScreen(targetImageData) {
  return new Promise((resolve, reject) => {
    const tempDir = app.getPath('temp');
    const tempTarget = path.join(tempDir, 'target_' + Date.now() + '.png');
    const tempResult = path.join(tempDir, 'result_' + Date.now() + '.json');
    
    const base64Data = targetImageData.replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(tempTarget, Buffer.from(base64Data, 'base64'));

    const ps1File = path.join(tempDir, 'findimg_' + Date.now() + '.ps1');
    const content = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$target = [System.Drawing.Image]::FromFile('${tempTarget.replace(/\\/g, '\\\\')}')
$tw = $target.Width
$th = $target.Height
$screen = [System.Windows.Forms.Screen]::PrimaryScreen
$bitmap = New-Object System.Windows.Forms.Bitmap($screen.Bounds.Width, $screen.Bounds.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen(0, 0, 0, 0, $screen.Bounds.Size)
$found = $false
$mx = 0; $my = 0
for ($x = 0; $x -le ($bitmap.Width - $tw); $x += 4) {
  for ($y = 0; $y -le ($bitmap.Height - $th); $y += 4) {
    $match = $true
    for ($tx = 0; $tx -lt $tw -and $match; $tx += 8) {
      for ($ty = 0; $ty -lt $th -and $match; $ty += 8) {
        $pc = $bitmap.GetPixel($x + $tx, $y + $ty)
        $tc = $target.GetPixel($tx, $ty)
        $diff = [Math]::Abs($pc.R - $tc.R) + [Math]::Abs($pc.G - $tc.G) + [Math]::Abs($pc.B - $tc.B)
        if ($diff -gt 60) { $match = $false }
      }
    }
    if ($match) { $found = $true; $mx = $x + $tw/2; $my = $y + $th/2; break }
  }
  if ($found) { break }
}
$target.Dispose()
$bitmap.Dispose()
$graphics.Dispose()
$result = @{ found = $found; x = $mx; y = $my } | ConvertTo-Json
$result | Out-File -FilePath '${tempResult.replace(/\\/g, '\\\\')}' -Encoding UTF8
Write-Output 'Done'
`;
    fs.writeFileSync(ps1File, content, 'utf8');
    exec(`powershell -ExecutionPolicy Bypass -File "${ps1File}"`, (err) => {
      try { fs.unlinkSync(ps1File); } catch(e) {}
      try { fs.unlinkSync(tempTarget); } catch(e) {}
      
      if (err) {
        reject(new Error('Image search failed: ' + err.message));
        return;
      }
      
      setTimeout(() => {
        if (fs.existsSync(tempResult)) {
          try {
            const content = fs.readFileSync(tempResult, 'utf8');
            fs.unlinkSync(tempResult);
            resolve(JSON.parse(content));
          } catch(e) {
            reject(new Error('Failed to read result'));
          }
        } else {
          resolve({ found: false, x: 0, y: 0 });
        }
      }, 100);
    });
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});