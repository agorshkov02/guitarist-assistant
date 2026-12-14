local root = assert(os.getenv("USERPROFILE")) .. [[\Downloads\Studing Guitar]]
local source = debug.getinfo(1, "S").source:sub(2):gsub("/", "\\")
local scriptDir = assert(source:match("^(.*\\)"))
local M = {}

local function normalize(path)
  return (path:gsub("/", "\\"))
end

local function inRoot(path)
  return normalize(path):sub(1, #root + 1):lower() == root:lower() .. "\\"
end

local function samePath(a, b)
  return normalize(a):lower() == normalize(b):lower()
end

local function newPath(title)
  title = title:gsub("^%s+", ""):gsub("%s+$", "")
  local device = title:match("^([^.]+)")
  local reserved = device and device:upper():gsub(" +$", "") or ""
  assert(title ~= "" and not title:match('[%c<>:"/\\|?*]') and not title:match("%.$"),
    "Use a Windows-friendly project name without a path.")
  assert(not ({CON=true, PRN=true, AUX=true, NUL=true, CONIN=true, CONOUT=true})[reserved]
    and not reserved:match("^COM[0-9]$") and not reserved:match("^LPT[0-9]$"),
    "Choose a name that Windows accepts as a file and folder.")
  return root .. "\\" .. title .. "\\" .. title .. ".rpp"
end

local function pathStatus(path)
  assert(inRoot(path) and path:lower():sub(-4) == ".rpp", "Save target must be an RPP inside Studing Guitar.")
  local hex = path:gsub(".", function(byte) return ("%02x"):format(byte:byte()) end)
  local windows = os.getenv("SystemRoot") or [[C:\Windows]]
  local cmd = ('"%s\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%scheck-project-path.ps1" -ProjectHex %s')
    :format(windows, scriptDir, hex)
  local result = reaper.ExecProcess(cmd, 10000) or ""
  local status = result:match("^0\r?\n([A-Z]+)%s*$")
  assert(status == "NEW" or status == "READY" or status == "EXISTS", "Cannot verify the Studing Guitar save path. " .. result)
  return status
end

local function checkCollision(project, current, destination, status)
  local index = 0
  while true do
    local other, filename = reaper.EnumProjects(index, "")
    if not other then break end
    assert(other == project or not samePath(filename, destination),
      "The target belongs to another open tab: " .. destination)
    index = index + 1
  end
  assert(samePath(current, destination) or status ~= "EXISTS",
    "The target already exists. Choose a different name: " .. destination)
end

function M.prepare(project, title)
  local active, current = reaper.EnumProjects(-1, "")
  assert(project and active == project, "Select the intended project tab before preparing the edit.")
  current = normalize(current)
  local destination = current
  if not inRoot(current) or title then
    local name = title or current:match("([^\\]+)%.[rR][pP][pP]$")
    assert(name, "An unsaved project needs a title.")
    destination = newPath(name)
  end
  local status = pathStatus(destination)
  checkCollision(project, current, destination, status)
  return {project = project, current = current, destination = destination}
end

function M.save(plan)
  local active, current = reaper.EnumProjects(-1, "")
  assert(active == plan.project and samePath(current, plan.current), "The project tab or its path changed.")
  local destination = plan.destination
  local status = pathStatus(destination)
  checkCollision(active, current, destination, status)
  local directory = assert(destination:match("^(.*)\\[^\\]+$"))
  if status == "NEW" then
    reaper.RecursiveCreateDirectory(directory, 0)
    status = pathStatus(destination)
    checkCollision(active, current, destination, status)
    assert(status == "READY", "Cannot create the project folder: " .. directory)
  end
  if samePath(current, destination) then
    reaper.Main_SaveProject(active, false)
  else
    reaper.Main_SaveProjectEx(active, destination, 8)
  end
  local savedProject, savedPath = reaper.EnumProjects(-1, "")
  assert(savedProject == active and samePath(savedPath, destination)
    and reaper.file_exists(destination) and reaper.IsProjectDirty(active) == 0,
    "REAPER did not confirm the save: " .. destination)
  return savedPath
end

if ... == "module" then return M end

local ok, result = pcall(function()
  local project, current = reaper.EnumProjects(-1, "")
  local title
  if not inRoot(current) then
    local guessed = normalize(current):match("([^\\]+)%.[rR][pP][pP]$") or ""
    local accepted
    accepted, title = reaper.GetUserInputs("REPAER", 1, "Project name:,extrawidth=180", guessed)
    if not accepted then return end
  end
  return M.save(M.prepare(project, title))
end)

if not ok then
  reaper.ShowMessageBox(tostring(result), "REPAER", 0)
elseif result then
  reaper.ShowConsoleMsg("REPAER saved " .. result .. "\n")
end
