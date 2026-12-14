-- EnumInstalledFX returns the path. fx_ident may append REAPER's VST ID.
return function(expected,actual)
 if type(actual)~="string" or not expected or expected=="" then return false end
 if actual==expected then return true end
 if actual:sub(1,#expected)~=expected then return false end
 local suffix=actual:sub(#expected+1)
 local ext=expected:lower():match("%.([^.]+)$")
 if ext=="dll" then return suffix:match("^<%-?%d+$")~=nil end
 local class=suffix:match("^<%-?%d+{(%x+)$")
 return ext=="vst3" and class~=nil and #class==32
end
