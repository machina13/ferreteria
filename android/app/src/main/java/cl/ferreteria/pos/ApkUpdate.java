package cl.ferreteria.pos;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import java.io.*;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class ApkUpdate {
 static final String FILE="auris-update.apk";
 static final long MAX=100L*1024*1024;
 static final class Metadata {
  final String version,sha; final long code,size;
  Metadata(JSONObject o)throws Exception{
   version=o.getString("version");sha=o.getString("sha256");code=o.getLong("versionCode");size=o.getLong("size");
   if(!version.matches("[0-9]+[.][0-9]+[.][0-9]+")||!sha.matches("[a-fA-F0-9]{64}")||code<1||code>2100000000L||size<1||size>MAX)throw new IOException("Invalid metadata");
  }
 }
 static Metadata metadata(String origin)throws Exception{
  HttpsURLConnection c=Connection.connect(origin+"buin/descargas/version.json");
  try{
   if(c.getResponseCode()!=200)throw new IOException("Metadata unavailable");
   return new Metadata(new JSONObject(Connection.body(c.getInputStream())));
  }finally{c.disconnect();}
 }
 static long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 static int flags(){return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;}
 static long installedCode(Context c)throws Exception{return code(c.getPackageManager().getPackageInfo(c.getPackageName(),0));}
 static Set<Signature> certs(PackageInfo p)throws IOException{
  Signature[] s=Build.VERSION.SDK_INT>=28?(p.signingInfo==null?null:p.signingInfo.getApkContentsSigners()):p.signatures;
  if(s==null||s.length==0)throw new IOException("No signers");
  Set<Signature> result=new HashSet<>();for(Signature x:s)result.add(x);return result;
 }
 static String hex(byte[] bytes){StringBuilder out=new StringBuilder();for(byte b:bytes)out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return out.toString();}
 static void downloadAndVerify(Context ctx,String origin,Metadata m)throws Exception{
  PackageManager pm=ctx.getPackageManager();
  PackageInfo current=pm.getPackageInfo(ctx.getPackageName(),flags());
  if(m.code<=code(current))throw new IOException("Not newer");
  File tmp=new File(ctx.getCacheDir(),"auris-update.part.apk"),dest=new File(ctx.getCacheDir(),FILE);
  if(dest.exists()&&!dest.delete())throw new IOException("Cannot clear old download");
  HttpsURLConnection c=Connection.connect(origin+"Auris.apk");
  try{
   if(c.getResponseCode()!=200)throw new IOException("APK unavailable");
   MessageDigest sha=MessageDigest.getInstance("SHA-256");long total=0;
   try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){
    byte[] b=new byte[32768];int n;
    while((n=in.read(b))!=-1){total+=n;if(total>m.size||total>MAX)throw new IOException("Size exceeded");out.write(b,0,n);sha.update(b,0,n);}
   }
   if(total!=m.size||!hex(sha.digest()).equalsIgnoreCase(m.sha))throw new IOException("Digest mismatch");
   PackageInfo next=pm.getPackageArchiveInfo(tmp.getAbsolutePath(),flags());
   if(next==null||!ctx.getPackageName().equals(next.packageName)||code(next)!=m.code||!m.version.equals(next.versionName)||!certs(current).equals(certs(next)))throw new IOException("Package identity mismatch");
   if(!tmp.renameTo(dest))throw new IOException("Cannot stage APK");
  }finally{c.disconnect();if(tmp.exists())tmp.delete();}
 }
 static void install(Activity a){
  Uri uri=Uri.parse("content://"+a.getPackageName()+".update/"+FILE);
  Intent i=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
  a.startActivity(i);
 }
}
