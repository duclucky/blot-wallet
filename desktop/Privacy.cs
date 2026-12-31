using System;
using System.Windows;
using System.Windows.Controls;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
    // Results belong to this view only. No stored IP, wallet address or balance.
    static bool ChainChecked(Obj answer){
        return answer!=null && answer.ContainsKey("chain") && (97.Equals(answer["chain"]) || 97L.Equals(answer["chain"])) &&
            answer.ContainsKey("connected") && true.Equals(answer["connected"]);
    }
    void PrivacyCenter(){
        Go("privacy");StartPage("","");
        var left=PaymentPane("Privacy check");
        var card=new StackPanel();
        card.Children.Add(Label("This session",14,OnGold,false));
        var headline=Heavy("Ready to check",23,OnGold);
        NameControl(headline,"privacyHeadline");
        headline.Margin=new Thickness(0,5,0,3);card.Children.Add(headline);
        var when=Label("No payment or balance request",14,OnGold);
        NameControl(when,"privacyTime");card.Children.Add(when);
        left.Children.Add(Printed(Tile(card,Gold,16),4));
        var local=FactLine(left,"privacyKey","Signing key","Not checked");
        var network=FactLine(left,"privacyRoute","BSC via Nym","Not checked");
        var hint=Text("Test your signing key locally and ask two providers for the network ID through Nym.",14,Ink);
        NameControl(hint,"privacyHint");
        hint.Margin=new Thickness(0,12,0,16);left.Children.Add(hint);
        var run=ButtonFor("privacyCheck","Run privacy check",async()=>{
            if(busy || account=="")return;
            int current=view;expiryTick=null;
            local.Text="Checking";network.Text="Not checked";
            headline.Text="Checking key";when.Text="Local signature test";
            hint.Text="No transaction is signed. Your key stays on this PC.";
            bool keyOk=false;
            await Call(new {cmd="verify_key"},"Checking your key",x=>keyOk=Convert.ToString(x)=="3309");
            if(current!=view || account=="")return;
            local.Text=keyOk?"Verified":"Unverified";
            if(!keyOk){
                headline.Text="Check incomplete";when.Text="Network check skipped";
                hint.Text="Could not verify your local key. Lock and reopen the wallet before trying again.";
                return;
            }
            network.Text="Checking";headline.Text="Checking route";when.Text="BSC Testnet";
            hint.Text="Waiting for both network checks. No direct fallback.";
            bool ok=false;
            await Pay("connect",new Obj(),answer=>ok=ChainChecked(answer),rejected:reason=>{});
            if(current!=view || account=="")return;
            network.Text=ok?"2 of 2 matched":"Unverified";
            headline.Text=ok?"Checks passed":"Check incomplete";
            when.Text="Checked at "+DateTime.Now.ToString("HH:mm:ss");
            hint.Text=ok?"Both providers reported BSC Testnet via Nym. This check covers these two requests only.":"Could not confirm BSC Testnet through Nym. No direct fallback. Retry when the network is available.";
            if(!ok)lastRoute="Network check failed";
            else {
                var elapsed=System.Diagnostics.Stopwatch.StartNew();
                var checkedAt=DateTime.UtcNow;
                expiryTick=delegate{
                    if(elapsed.Elapsed.TotalMinutes<1 && (DateTime.UtcNow-checkedAt).TotalMinutes<1)return;
                    expiryTick=null;headline.Text="Check again";network.Text=local.Text="Expired";
                    hint.Text="Results expire after one minute. Run a new check to verify this session.";
                };
            }
        },true);
        left.Children.Add(run);
        run.HorizontalAlignment=HorizontalAlignment.Left;
        var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
        StackPanel open,closed;
        right.Children.Add(Slip("closedSide","What stays private",false,out closed));
        SlipLine(closed,"cUSDCMock amounts","Encrypted with Zama","tokenPrivacy");
        SlipLine(closed,"Your internet address","Behind Nym","routePrivacy");
        var rule=Text("Both people in a payment can read its amount. If Nym is unavailable, the wallet stops instead of connecting directly.",14,Ink);
        NameControl(rule,"directPolicy");rule.Margin=new Thickness(0,4,0,0);closed.Children.Add(rule);
        var slip=Slip("openSide","What everyone can see",true,out open);slip.Margin=new Thickness(0,14,0,0);right.Children.Add(slip);
        SlipLine(open,"Addresses, fees and times","Public","publicPrivacy");
        SlipLine(open,"USDCMock and tBNB amounts","Public");
        SlipLine(open,"Amounts you convert","Public");
        var settings=Small(ButtonFor("privacyOptions","Privacy settings",Security));settings.Margin=new Thickness(0,14,0,0);right.Children.Add(settings);
        Add(Columns(left,right,1.04));
    }

    // Only the private payment flow has an encrypted transfer amount.
    // The same two colours mean the same two audiences on every review.
    Border PrivacyPreview(string kind){
        bool confidential=kind=="private",alone=kind=="activate" || kind=="credit" || kind=="fund" || kind=="shield" || kind=="unshield" || kind=="finalize";
        var grid=new Grid();
        grid.ColumnDefinitions.Add(new ColumnDefinition());grid.ColumnDefinitions.Add(new ColumnDefinition());
        string open=kind=="activate"?"Your address, the time and the fee":(alone?"Your address":"Both addresses")+(confidential?"":", the amount")+", the time and the fee";
        grid.Children.Add(Audience("privacyPublic",Loud,"Everyone can see",open,new CornerRadius(6,0,0,6)));
        var closed=Audience("privacyPreview",Hush,confidential?"Only you two can see":"Stays private",confidential?"The amount":"Nothing in this step",new CornerRadius(0,6,6,0));
        Grid.SetColumn(closed,1);grid.Children.Add(closed);
        return new Border{Child=grid,Margin=new Thickness(0,12,0,0)};
    }
    static Border Audience(string id,string color,string who,string what,CornerRadius corner){
        var panel=new StackPanel();
        panel.Children.Add(Label(who,14,Ink));
        var line=Text(what,14,Ink);line.Margin=new Thickness(0,3,0,0);NameControl(line,id);
        panel.Children.Add(line);
        return new Border{Child=panel,Background=ColorOf(color),Padding=new Thickness(14,10,12,12),CornerRadius=corner};
    }
}
