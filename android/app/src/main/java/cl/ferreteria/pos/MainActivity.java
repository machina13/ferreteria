package cl.ferreteria.pos;
import android.app.*;
import android.content.*;
import android.database.*;
import android.database.sqlite.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.net.Socket;
import java.net.InetSocketAddress;
import android.net.Uri;
import android.util.Base64;
import android.bluetooth.*;
import java.security.SecureRandom;
import java.security.MessageDigest;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
public class MainActivity extends Activity {
 static final String base=Connection.LOCAL;
 final Connection connection=new Connection();
 final ExecutorService network=Executors.newSingleThreadExecutor();
 volatile String webOrigin="";
 volatile String mode="public";
 Button back;
 boolean opening=false,externalActivity=false;
 String exportData,exportType,exportName;
 final ExecutorService printing=Executors.newSingleThreadExecutor();
 final static String PUBLIC_APK=BuildConfig.AURIS_APK_URL;
 WebView pos,web;
 SQLiteDatabase db;
 PermissionRequest camera;
 LinearLayout root;
 boolean locked,authenticating;
 public void onCreate(Bundle b){
  super.onCreate(b);
  if((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)WebView.setWebContentsDebuggingEnabled(true);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  root=new LinearLayout(this);root.setOrientation(1);root.setFitsSystemWindows(true);setContentView(root);
  unlock();
 }
 void unlock(){
  locked=true;authenticating=true;
  Intent i=((KeyguardManager)getSystemService(KEYGUARD_SERVICE)).createConfirmDeviceCredentialIntent("AURIS","Desbloquee la caja");
  if(i==null){Toast.makeText(this,"Configure un PIN o patrón en Android",1).show();finish();return;}
  startActivityForResult(i,1);
 }
 protected void onActivityResult(int r,int code,Intent data){
  super.onActivityResult(r,code,data);
  if(r==20||r==21||r==22){
   externalActivity=false;
   if(code==RESULT_OK&&data!=null&&data.getData()!=null){
    try{
     if(r==20||r==22){
      try(InputStream in=getContentResolver().openInputStream(data.getData());ByteArrayOutputStream out=new ByteArrayOutputStream()){
       byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>(r==22?650000:6000000))throw new IOException("Archivo demasiado grande");}
       String raw=Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
       pos.evaluateJavascript((r==22?"window.photoReply060(":"window.fileReply(")+JSONObject.quote(raw)+")",null);
      }
     }else{try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"w")){out.write(Base64.decode(exportData,Base64.DEFAULT));}notice("Archivo guardado");}
    }catch(Exception ex){notice(r==22?"Fotografía no válida o mayor a 650 KB":"No se pudo procesar el archivo");}
   }
   return;
  }
  if(r!=1)return;
  if(code!=RESULT_OK){finish();return;}
  authenticating=false;locked=false; root.setVisibility(0);
  if(pos!=null)return;
  mode=getPreferences(MODE_PRIVATE).getString("connection","public");
  db=openOrCreateDatabase("auris2.db",0,null);
  db.execSQL("CREATE TABLE IF NOT EXISTS caja(id INTEGER PRIMARY KEY,data TEXT)");
  back=new Button(this);back.setText("← Volver a caja móvil");back.setBackgroundColor(0xffff8700);root.addView(back);
  pos=view(true);web=view(false);
  back.setVisibility(8);web.setVisibility(8);
  back.setOnClickListener(v->{opening=false;web.stopLoading();web.setVisibility(8);back.setVisibility(8);pos.setVisibility(0);pos.evaluateJavascript("sync()",null);});
  pos.addJavascriptInterface(new Object(){
   @JavascriptInterface public String read(){StringBuilder b=new StringBuilder();
    for(int i=1;;i+=100000){try(Cursor c=db.rawQuery("SELECT substr(data,?,100000) FROM caja WHERE id=1",new String[]{""+i})){if(!c.moveToFirst())return "{}";String t=c.getString(0);if(t.isEmpty())return b.toString();b.append(t);}}}
   @JavascriptInterface public void save(String s){db.execSQL("INSERT OR REPLACE INTO caja VALUES(1,?)",new Object[]{s});}
   @JavascriptInterface public String mode(){return mode;}
   @JavascriptInterface public boolean hasNetwork(){return networkAvailable();}
   @JavascriptInterface public String previousMode(){
    if(!"offline".equals(mode))return "local".equals(mode)?"local":"public";
    return "local".equals(getPreferences(MODE_PRIVATE).getString("previousConnection","public"))?"local":"public";
   }
   @JavascriptInterface public boolean select(String value){
    if(!"local".equals(value)&&!"public".equals(value)&&!"offline".equals(value))return false;
    android.content.SharedPreferences pref=getPreferences(MODE_PRIVATE);
    String prior="offline".equals(value)?previousMode():value;
    if(!pref.edit().putString("connection",value).putString("previousConnection",prior).commit())return false;
    mode=value;return true;
   }
   @JavascriptInterface public void online(){runOnUiThread(()->openOnline());}
   @JavascriptInterface public void openAdmin(String target){if(target!=null&&(target.equals("users")||target.equals("receipts")||target.matches("receipts/[1-9][0-9]{0,10}")))runOnUiThread(()->openOnlinePath("odoo/"+target));}
   @JavascriptInterface public void rpc(String id,String data){
    if(!id.matches("[0-9]+"))return;
    final String selected=mode;
    if("offline".equals(selected)){reply(id,null,"Offline manual");return;}
    if(!networkAvailable()){reply(id,null,"Sin red");return;}
    network.execute(()->{
     try{
      if(!selected.equals(mode)||"offline".equals(mode))throw new IOException("Offline manual");
      JSONObject input=new JSONObject(data);
      String op=input.getJSONObject("params").getJSONArray("args").getString(0);
      if(!java.util.Arrays.asList("mobile_catalog","mobile_sale","mobile_snapshot","mobile_apply","return_candidates","return_history","supplier_return","workbook_import").contains(op))throw new IOException("Operación no permitida");
      String origin=connection.resolve(selected,"mobile_catalog".equals(op)||"mobile_snapshot".equals(op));
      if(!selected.equals(mode)||"offline".equals(mode))throw new IOException("Offline manual");
      String endpoint=origin+Connection.RPC;
      HttpsURLConnection c=Connection.connect(endpoint);
      try{
       c.setRequestMethod("POST");c.setDoOutput(true);
       c.setRequestProperty("Content-Type","application/json");
       c.setRequestProperty("Accept","application/json");
       String cookie=CookieManager.getInstance().getCookie(endpoint);
       if(cookie==null||!cookie.contains("session_id="))throw new IOException("Sesión vencida");
       c.setRequestProperty("Cookie",cookie);
       byte[] bytes=data.getBytes(StandardCharsets.UTF_8);
       c.setFixedLengthStreamingMode(bytes.length);
       try(OutputStream out=c.getOutputStream()){out.write(bytes);}
       int status=c.getResponseCode();
       if(status==401||status==403||status==303)throw new IOException("Sesión vencida");
       if(status!=200)throw new IOException("Servidor no disponible");
       String content=Connection.body(c.getInputStream());
       new JSONObject(content);
       for(java.util.Map.Entry<String,java.util.List<String>> entry:c.getHeaderFields().entrySet()){
        if("Set-Cookie".equalsIgnoreCase(entry.getKey()))for(String val:entry.getValue())CookieManager.getInstance().setCookie(endpoint,val);
       }
       CookieManager.getInstance().flush();
       reply(id,content,null);
      }finally{c.disconnect();}
     }catch(Exception ex){reply(id,null,"Offline manual".equals(ex.getMessage())?"Offline manual":"Sesión vencida".equals(ex.getMessage())?"Sesión vencida":"Sin conexión con Odoo");}
    });
   }
   @JavascriptInterface public boolean hasPin(int uid){return getPreferences(MODE_PRIVATE).contains("pin."+uid);}
   @JavascriptInterface public boolean pin(int uid,String digits,boolean create){
    try{
     if(uid<=0||!digits.matches("[0-9]{6,12}"))return false;
     android.content.SharedPreferences pref=getPreferences(MODE_PRIVATE);
     String key="pin."+uid;String stored=pref.getString(key,"");
     if(create){
      if(!stored.isEmpty())return false;
      byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
      String v=Base64.encodeToString(salt,Base64.NO_WRAP)+":"+Base64.encodeToString(pinHash(digits,salt),Base64.NO_WRAP);
      return pref.edit().putString(key,v).commit();
     }
     if(stored.isEmpty()||pref.getLong(key+".until",0)>System.currentTimeMillis())return false;
     String[] parts=stored.split(":");
     boolean ok=MessageDigest.isEqual(pinHash(digits,Base64.decode(parts[0],Base64.DEFAULT)),Base64.decode(parts[1],Base64.DEFAULT));
     int failures=ok?0:pref.getInt(key+".fail",0)+1;
     pref.edit().putInt(key+".fail",failures>=5?0:failures).putLong(key+".until",failures>=5?System.currentTimeMillis()+60000:0).apply();
     return ok;
    }catch(Exception e){return false;}
   }
   @JavascriptInterface public void logout(){
    runOnUiThread(()->{
     web.stopLoading();web.loadUrl("about:blank");
     final String selected=mode;opening=true;
     network.execute(()->{
      try{if("offline".equals(selected)||"offline".equals(mode))throw new IOException("Offline manual");String origin=connection.resolve(selected,false);String url=origin+"web/session/logout?redirect=/web/login";HttpsURLConnection c=Connection.connect(url);try{String cookie=CookieManager.getInstance().getCookie(origin);if(cookie!=null)c.setRequestProperty("Cookie",cookie);c.getResponseCode();}finally{c.disconnect();}}catch(Exception ignored){}
      runOnUiThread(()->CookieManager.getInstance().removeAllCookies(v->{CookieManager.getInstance().flush();opening=false;}));
     });
    });
   }
   @JavascriptInterface public String template(String name){
    if(!"productos".equals(name)&&!"compras".equals(name))return "";
    try(InputStream in=getAssets().open(name+".xlsx");ByteArrayOutputStream out=new ByteArrayOutputStream()){
     byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
     return Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
    }catch(Exception e){return "";}
   }
   @JavascriptInterface public void pick(){runOnUiThread(()->{
    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"text/csv","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain","application/octet-stream","application/json"});
    externalActivity=true;startActivityForResult(i,20);
   });}
   @JavascriptInterface public void pickPhoto(){runOnUiThread(()->{
    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("image/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});
    externalActivity=true;startActivityForResult(i,22);
   });}
   @JavascriptInterface public void export(String name,String mime,String data){runOnUiThread(()->{
    exportName=name;exportType=mime;exportData=data;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.setType(mime);i.addCategory(Intent.CATEGORY_OPENABLE);i.putExtra(Intent.EXTRA_TITLE,name);externalActivity=true;startActivityForResult(i,21);
   });}
   @JavascriptInterface public void share(String value){runOnUiThread(()->{
    Intent i=new Intent(Intent.ACTION_SEND);i.setType("text/plain");i.putExtra(Intent.EXTRA_TEXT,value);startActivity(Intent.createChooser(i,"Compartir comprobante"));
   });}
   @JavascriptInterface public void version(){
    final String selected=mode;
    if("offline".equals(selected))return;
    network.execute(()->{
    if(!selected.equals(mode)||"offline".equals(mode))return;
    String latest="";
    try{String origin=connection.resolve(selected,false);if(!selected.equals(mode))return;HttpsURLConnection c=Connection.connect(origin+"buin/descargas/version.json");try{if(c.getResponseCode()==200)latest=new JSONObject(Connection.body(c.getInputStream())).optString("version");}finally{c.disconnect();}}catch(Exception ignored){}
    final String v=latest;runOnUiThread(()->pos.evaluateJavascript("window.updateReply("+JSONObject.quote(v)+")",null));
   });}
   @JavascriptInterface public void download(){runOnUiThread(()->{if("offline".equals(mode)){offlineNotice();return;}startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(PUBLIC_APK)));});}
   @JavascriptInterface public void printerSettings(){runOnUiThread(()->{try{startActivity(new Intent("android.settings.ACTION_PRINT_SETTINGS"));}catch(Exception e){startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));}});}
   @JavascriptInterface public void bluetoothSettings(){runOnUiThread(()->startActivity(new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS)));}
   @JavascriptInterface public String bluetooth(){
    if(Build.VERSION.SDK_INT>=31&&checkSelfPermission("android.permission.BLUETOOTH_CONNECT")!=0){runOnUiThread(()->requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"},8));return "[]";}
    org.json.JSONArray list=new org.json.JSONArray();
    try{BluetoothAdapter ad=((BluetoothManager)getSystemService(BLUETOOTH_SERVICE)).getAdapter();if(ad!=null)for(BluetoothDevice dev:ad.getBondedDevices())list.put(new JSONObject().put("name",dev.getName()).put("address",dev.getAddress()));}catch(Exception ignored){}
    return list.toString();
   }
   @JavascriptInterface public void thermal(String type,String target,int port,String text,boolean cut,int copies){
    printing.execute(()->{
     try{
      if(copies<1||copies>5||text.length()>32000)throw new IOException("Tamaño de impresión inválido");
      byte[] bytes=escpos(text,cut,copies);
      if("tcp".equals(type)){
       java.net.InetAddress address=java.net.InetAddress.getByName(target);
       if(!address.isSiteLocalAddress()||port<1||port>65535)throw new IOException("IP local o puerto inválidos");
       try(Socket socket=new Socket()){socket.connect(new InetSocketAddress(address,port),5000);socket.getOutputStream().write(bytes);socket.getOutputStream().flush();}
      }else if("bt".equals(type)){
       if(Build.VERSION.SDK_INT>=31&&checkSelfPermission("android.permission.BLUETOOTH_CONNECT")!=0)throw new IOException("Autorice Bluetooth");
       BluetoothAdapter ad=((BluetoothManager)getSystemService(BLUETOOTH_SERVICE)).getAdapter();
       if(ad==null)throw new IOException("Bluetooth no disponible");
       BluetoothDevice dev=ad.getRemoteDevice(target);
       if(!ad.getBondedDevices().contains(dev))throw new IOException("Empareje primero la impresora");
       try(BluetoothSocket socket=dev.createRfcommSocketToServiceRecord(java.util.UUID.fromString("00001101-0000-1000-8000-00805F9B34FB"))){socket.connect();socket.getOutputStream().write(bytes);socket.getOutputStream().flush();}
      }else throw new IOException("Elija un tipo de impresora");
      printReply("Datos enviados a impresora; compruebe el papel.");
     }catch(Exception ex){printReply("No se pudo imprimir: "+ex.getMessage());}
    });
   }
   @JavascriptInterface public void print(){runOnUiThread(()->((android.print.PrintManager)getSystemService(PRINT_SERVICE)).print("Voucher",pos.createPrintDocumentAdapter("Voucher"),null));}
  },"Caja");
  pos.loadUrl(base+"movil/index.html");
 }
 static byte[] pinHash(String digits,byte[] salt)throws Exception{
  PBEKeySpec spec=new PBEKeySpec(digits.toCharArray(),salt,150000,256);
  try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}
 }
 static byte[] escpos(String text,boolean cut,int copies)throws IOException{return EscPos.encode(text,cut,copies);}
 void notice(String val){runOnUiThread(()->{if(pos!=null)pos.evaluateJavascript("window.AurisUI && AurisUI.notice("+JSONObject.quote(val)+")",null);else Toast.makeText(this,val,Toast.LENGTH_LONG).show();});}
 void printReply(String val){notice(val);}
 void reply(String id,String content,String error){
  runOnUiThread(()->{if(pos!=null)pos.evaluateJavascript("window.rpcReply("+id+","+JSONObject.quote(content==null?"":content)+","+JSONObject.quote(error==null?"":error)+")",null);});
 }
 boolean networkAvailable(){
  try{android.net.ConnectivityManager cm=(android.net.ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);return cm!=null&&cm.getActiveNetwork()!=null;}catch(Exception ex){return true;}
 }
 void offlineNotice(){notice("Offline manual activo. Vuelve a conexión desde Inicio.");}
 void openOnline(){openOnlinePath("odoo/buin");}
 void openOnlinePath(String path){
  if("offline".equals(mode)){offlineNotice();return;}
  if(opening)return;
  opening=true;
  final String selected=mode;
  network.execute(()->{
   try{
    if(!selected.equals(mode)||"offline".equals(mode))throw new IOException("Offline manual");
    String origin=connection.resolve(selected,true);
    runOnUiThread(()->{
     if(!opening)return;
     if(!selected.equals(mode)||"offline".equals(mode)){opening=false;offlineNotice();return;}
     opening=false;webOrigin=origin;
     pos.setVisibility(8);back.setVisibility(0);web.setVisibility(0);
     web.clearCache(false);web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
     String cookie=CookieManager.getInstance().getCookie(origin);
     web.loadUrl(cookie!=null&&cookie.contains("session_id=")?origin+path:origin+"web/login?redirect="+Uri.encode("/"+path)+"&mobile="+System.currentTimeMillis());
    });
   }catch(Exception ex){runOnUiThread(()->{opening=false;notice("Odoo no disponible. La caja local sigue operativa.");});}
  });
 }
 protected void onStop(){super.onStop();if(!locked&&!externalActivity){root.setVisibility(4);locked=true;}}
 protected void onRestart(){super.onRestart();if(locked&&!authenticating&&pos!=null)unlock();}
 WebView view(boolean local){
  WebView w=new WebView(this);root.addView(w,new LinearLayout.LayoutParams(-1,0,1));
  WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  w.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,String url){return local||!url.startsWith(webOrigin);}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    String url=req.getUrl().toString();
    if(!local)return null;

    if(url.startsWith(base+"movil/")){
     String file=url.substring((base+"movil/").length());
     if(file.matches("index[.]html|app[.]js|ui[.]css|banner[.]svg|scan[.]js|zip[.]js|inline-ui[.]js|experience[.]js|video-ui[.]js|video-ui[.]css"))try{
      return new WebResourceResponse(file.endsWith("html")?"text/html":file.endsWith("js")?"application/javascript":file.endsWith("svg")?"image/svg+xml":"text/css","UTF-8",getAssets().open(file));
     }catch(Exception ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",null);
   }
  });
  w.setWebChromeClient(new WebChromeClient(){
   public void onPermissionRequest(PermissionRequest p){
    if(!(local?base:webOrigin).equals(p.getOrigin().toString()+ (p.getOrigin().toString().endsWith("/")?"":"/"))||!java.util.Arrays.asList(p.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){p.deny();return;}
    if(checkSelfPermission("android.permission.CAMERA")==0)p.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    else{camera=p;requestPermissions(new String[]{"android.permission.CAMERA"},7);}
   }
   public void onPermissionRequestCanceled(PermissionRequest p){if(camera==p)camera=null;}
  });return w;
 }
 public void onRequestPermissionsResult(int n,String[] p,int[] g){if(n==7&&camera!=null){if(g.length>0&&g[0]==0)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else camera.deny();camera=null;}}
 public void onBackPressed(){if(web.getVisibility()==0)root.getChildAt(0).performClick();else if(pos!=null)pos.evaluateJavascript("window.AurisUI ? AurisUI.back() : false",v->{if("false".equals(v))moveTaskToBack(true);});}
}
