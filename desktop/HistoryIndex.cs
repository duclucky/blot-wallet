using System;
using System.IO;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
    // Only token-wide public fields are present. Read the same resource for every wallet.
    const int SnapshotHeader=94, SnapshotRow=188;
    const string Token97="0xbD875FBC6048461f703691793049Da082CeF9e78";
    static string HashAt(byte[] bytes,int offset){
        return "0x"+BitConverter.ToString(bytes,offset,32).Replace("-","").ToLowerInvariant();
    }
    static bool MatchAddress(byte[] bytes,int at,byte[] wanted){
        for(int i=0;i<42;i++)if(bytes[at+i]!=wanted[i])return false;
        return true;
    }
    static Ledger LocalSnapshot(string address){
        using(var source=typeof(Wallet).Assembly.GetManifestResourceStream("history97.bin")){
            if(source==null || source.Length<SnapshotHeader || source.Length>SnapshotHeader+250000*SnapshotRow)
                throw new InvalidDataException();
            var bytes=new BinaryReader(source).ReadBytes((int)source.Length);
            using(var sha=SHA256.Create()){
                if(BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","")!=IndexDigest)
                    throw new InvalidDataException();
            }
            return ParseSnapshot(bytes,address);
        }
    }
    static Ledger ParseSnapshot(byte[] bytes,string address){
        int count=BitConverter.ToInt32(bytes,90);
        long tip=BitConverter.ToUInt32(bytes,12);
        if(address.Length!=42 || Encoding.ASCII.GetString(bytes,0,4)!="QW98" ||
            BitConverter.ToInt32(bytes,4)!=97 || BitConverter.ToInt32(bytes,8)!=TokenStart ||
            Encoding.ASCII.GetString(bytes,16,42)!=Token97 || tip<TokenStart ||
            count<=0 || count>250000 || bytes.Length!=SnapshotHeader+count*SnapshotRow)
            throw new InvalidDataException();
        var target=Encoding.ASCII.GetBytes(address);
        var rows=new List<Obj>();
        for(int p=SnapshotHeader;p<bytes.Length;p+=SnapshotRow){
            if(!MatchAddress(bytes,p+8,target) && !MatchAddress(bytes,p+50,target))continue;
            rows.Add(new Obj{{"block",BitConverter.ToUInt32(bytes,p)},{"index",BitConverter.ToInt32(bytes,p+4)},
                {"from",Encoding.ASCII.GetString(bytes,p+8,42)},{"to",Encoding.ASCII.GetString(bytes,p+50,42)},
                {"hash",HashAt(bytes,p+92)},{"canonical",HashAt(bytes,p+124)},{"handle",HashAt(bytes,p+156)}});
        }
        var value=new Ledger{account=address,first=TokenStart,floor=TokenStart,last=tip,snapshotThrough=tip,
            anchor=HashAt(bytes,58),windows=new List<BlockWindow>{new BlockWindow{start=TokenStart,end=tip}},rows=rows};
        value.Restore();
        return value;
    }
}
