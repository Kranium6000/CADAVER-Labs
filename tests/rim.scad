$fn=80;
module tier(w,d,h,r,b){
 hull()for(x=[r,w-r],y=[r,d-r]){
 translate([x,y,0])cylinder(r=r,h=h-b);
 translate([x,y,h-.05])cylinder(r=r-b,h=.05);
 }
}
difference(){
 union(){tier(36,26,38,1.9,.26);translate([9,.6,37.9])tier(18,18,5,1.3,.24);}
 translate([18,30,0])rotate([90,0,0])cylinder(h=40,r=8);
}
