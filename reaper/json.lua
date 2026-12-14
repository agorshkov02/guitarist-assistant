local J={null={}}
local array={__jsontype="array"}
function J.array(t) return setmetatable(t or {},array) end
function J.isArray(t) return getmetatable(t)==array end
local escapes={['"']='"',['\\']='\\',['/']='/',b='\b',f='\f',n='\n',r='\r',t='\t'}
function J.encode(x)
 if x==J.null or x==nil then return "null" end
 if type(x)=="boolean" then return tostring(x) end
 if type(x)=="number" then assert(math.abs(x)<math.huge); return string.format("%.17g",x) end
 if type(x)=="string" then
  return '"'..x:gsub('[%c\\"]',function(c) return string.format("\\u%04x",c:byte()) end)..'"'
 end
 local out={}
 if getmetatable(x)==array then
  for i,v in ipairs(x) do out[i]=J.encode(v) end
  return "["..table.concat(out,",").."]"
 end
 for k,v in pairs(x) do assert(type(k)=="string"); out[#out+1]=J.encode(k)..":"..J.encode(v) end
 table.sort(out)
 return "{"..table.concat(out,",").."}"
end
function J.decode(s,raw)
 local i=1
 local function nextchar()
  i=s:find("%S",i) or #s+1
  return s:sub(i,i)
 end
 local function hex()
  local h=s:sub(i,i+3)
  assert(#h==4 and h:match("^%x+$")); i=i+4
  return tonumber(h,16)
 end
 local function str()
  assert(nextchar()=='"'); i=i+1
  local out={}
  while true do
   local j=assert(s:find('[\\%z\1-\31"]',i))
   out[#out+1]=s:sub(i,j-1)
   local c=s:sub(j,j); i=j+1
   if c=='"' then return table.concat(out) end
   assert(c=="\\"); c=s:sub(i,i); i=i+1
   if c=="u" then
    local n=hex()
    if n>=0xd800 and n<=0xdbff then
     assert(s:sub(i,i+1)=="\\u"); i=i+2
     local low=hex(); assert(low>=0xdc00 and low<=0xdfff)
     n=0x10000+(n-0xd800)*1024+low-0xdc00
    end
    assert(n<0xd800 or n>0xdfff)
    out[#out+1]=utf8.char(n)
   else out[#out+1]=assert(escapes[c]) end
  end
 end
 local function parse(depth)
  assert(depth<64)
  local c=nextchar()
  if c=='"' then return str() end
  if c=="[" or c=="{" then
   local obj=c=="{"
   local a=obj and {} or J.array()
   local close=obj and "}" or "]"
   i=i+1
   if nextchar()~=close then
    while true do
     local k=#a+1
     if obj then k=str(); assert(a[k]==nil and nextchar()==":"); i=i+1 end
     local start=i
     a[k]=parse(depth+1)
     if depth==0 and k=="args" and type(raw)=="table" then raw.args=s:sub(start,i-1) end
     if nextchar()==close then break end
     assert(nextchar()==","); i=i+1
    end
   end
   i=i+1; return a
  end
  local token=assert(s:match("^[^%s,%]%}]+",i))
  i=i+#token
  if token=="true" then return true elseif token=="false" then return false elseif token=="null" then return J.null end
  local mantissa=token:gsub("[eE][+%-]?%d+$","")
  assert(mantissa:match("^%-?%d+$") or mantissa:match("^%-?%d+%.%d+$"))
  assert(not mantissa:match("^%-?0%d"))
  local n=assert(tonumber(token))
  assert(n>-math.huge and n<math.huge)
  return n
 end
 local result=parse(0); assert(nextchar()==""); return result
end
return J
