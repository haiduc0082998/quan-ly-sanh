// Fixed inspection standards supplied by F&B. IDs remain stable across dates.
const foyer = [
  ['09:00','09:30',[
    ['1','Kiểm tra nguồn điện bản thông tin sảnh Castor trước cửa sảnh'],
    ['2','Kiểm tra bàn cocktail: vệ sinh, vị trí sắp xếp, chất lượng, số lượng'],
    ['3','Kiểm tra kho ngoài Foyer'],
    ['4','Kiểm tra bộ bàn ghế lễ tân đúng tiêu chuẩn, sắp xếp hợp lý'],
    ['5','Kiểm tra Barrier (nếu có)'],
    ['6','Kiểm tra backdrop, Booth, Standee (chính xác về nội dung, tên Cty theo sự kiện, hình thức trình bày, chất liệu đảm bảo, ánh sáng cho backdrop…)'],
    ['7','Kiểm tra vệ sinh phòng hậu cần Castor 1 - 2 - 3'],
    ['8','Kiểm tra cửa sổ kính'],
    ['9','Kiểm tra nhà vệ sinh (tình trạng hoạt động)'],
    ['10','Kiểm tra khu vực hút thuốc'],
    ['11','Kiểm tra vệ sinh thảm'],
    ['12','Kiểm tra các thùng rác: vị trí, vệ sinh'],
    ['13','Kiểm tra hệ thống dây điện các loại phải đảm bảo an toàn, gọn gàng, thẩm mỹ (Lần 1)'],
    ['14','Kiểm tra thông tin các loại hoa theo BEO như lễ tân, bàn cocktail… (số lượng thực tế theo bố trí, theo tiêu chuẩn, tông màu…)'],
  ]],
  ['14:00','15:00',[
    ['15','Kiểm tra bố trí các loại hoa như lễ tân, bàn cocktail… (số lượng phù hợp, theo tiêu chuẩn, tông màu…)'],
    ['16','Kiểm tra hệ thống dây điện các loại phải đảm bảo an toàn, gọn gàng, thẩm mỹ (Lần 2)'],
  ]],
  ['16:00','16:30',[
    ['17','Kiểm tra bảng thông tin LCD trước cửa sảnh'],
    ['18','Kiểm tra bảng quảng cáo'],
    ['19','Kiểm tra: Hệ thống đèn, âm thanh, máy lạnh (tình trạng hoạt động đúng theo quy định)'],
    ['20','Kiểm tra hệ thống dây điện các loại phải đảm bảo an toàn, gọn gàng, thẩm mỹ (Lần 3)'],
    ['21','Kiểm tra khu vực hút thuốc'],
    ['22','Kiểm tra nhà vệ sinh (tình trạng hoạt động)'],
    ['23','Thông tin cho lễ tân hướng dẫn khách theo trục yêu cầu từ khách hàng (nếu có) hoặc thông tin đặc biệt'],
  ]],
];
const boh = [
  ['09:00','09:30',[
    ['1','Kiểm tra vệ sinh'],
    ['2','Kiểm tra hệ thống đèn (tình trạng, hoạt động phù hợp…)'],
    ['3','Kiểm tra quạt thổi ngăn mùi'],
    ['4','Kiểm tra thảm lót ra vào cửa hậu cần'],
    ['5','Kiểm tra khu vực uống nước của nhân viên'],
    ['6','Kiểm tra rèm cửa'],
    ['7','Kiểm tra khu vực chứa rác (vệ sinh, phân loại rác…)'],
    ['8','Kiểm tra thùng chứa vật dụng bể vỡ'],
    ['9','Kiểm tra vị trí vật dụng trên kệ inox hậu cần (đúng vị trí theo quy định)'],
    ['10','Kiểm tra xe kéo inox (số lượng, vị trí, tình trạng…)'],
    ['11','Kiểm tra tray stand gỗ (số lượng, vị trí, tình trạng…)'],
    ['12','Kiểm tra thảm nhựa chống trượt (số lượng, vị trí, tình trạng, thời gian trải thảm…)'],
    ['13','Kiểm tra khu vực PCCC (vật dụng không cản trở)'],
    ['14','Kiểm tra khu vực thang nâng (vệ sinh, vật dụng gọn gàng…)'],
    ['15','Kiểm tra lối thoát hiểm thang sắt (không có vật dụng cản trở)'],
    ['16','Kiểm tra khu vực tủ điện (không vật dụng cản trở)'],
    ['17','Kiểm tra vệ sinh - vật dụng gọn gàng khu vực 4B, 5B (F-G)'],
  ]],
  ['09:30','10:00',[
    ['18','Kiểm tra việc chuẩn bị vật dụng bố trí bàn tiệc'],
    ['18a','Kiểm tra thực đơn (thứ tự món ăn theo BEO, chính tả…)'],
    ['19','Kiểm tra việc chuẩn bị vật dụng liên quan đến món ăn và loại hình tiệc (số lượng, vị trí, tình trạng…)'],
  ]],
  ['16:00','17:00',[
    ['20','Kiểm tra việc bàn giao vật dụng liên quan giữa F&B và Bếp'],
    ['21','Kiểm tra xe chứa mâm phục vụ (bàn giao Steward trước thời điểm diễn ra tiệc)'],
    ['22','Kiểm tra thực đơn giữa F&B và Bếp (trình tự món ăn, cách trình bày, cách phục vụ…)'],
    ['23','Kiểm tra vật dụng dự trù phục vụ tiệc (số lượng, vị trí…)'],
    ['24','Kiểm tra số lượng mâm phục vụ, mâm súp, mâm tròn, hộp đóng gói thức ăn, túi giấy, túi nhựa mang về → Phục vụ tiệc'],
    ['25','Kiểm tra việc bàn giao khu vực ra món tráng miệng giữa F&B và Bếp (vị trí, thời gian…)'],
    ['26','Kiểm tra việc bàn giao xe chứa mâm phục vụ giữa F&B và Steward'],
    ['27','Kiểm tra việc bố trí khu vực hoạt động của Steward phù hợp với số lượng khách và vị trí sảnh tiệc'],
    ['28','Kiểm tra thời gian bố trí nhân viên Steward tương ứng với thời gian phục vụ tiệc'],
    ['29','Kiểm tra việc trải thảm nhựa chống trượt'],
  ]],
];
const ballroom = [
  [
    "09:00",
    "09:30",
    [
      [
        "1",
        "Kiểm tra vệ sinh sảnh, vật dụng gọn gàng"
      ],
      [
        "2",
        "Kiểm tra kho chứa Partition"
      ],
      [
        "3",
        "Kiểm tra vệ sinh sau sân khấu"
      ],
      [
        "4",
        "Kiểm tra khu vực bố trí nước uống cho đơn vị tổ chức sự kiện"
      ],
      [
        "5",
        "Kiểm tra khu vực chứa rác dành cho sự kiện"
      ],
      [
        "6",
        "Kiểm tra rèm sân khấu"
      ],
      [
        "7",
        "Kiểm tra cửa sổ kính ( trục 9-10 )"
      ],
      [
        "8",
        "Kiểm tra quầy bar"
      ],
      [
        "9",
        "Kiểm tra tủ lạnh ( vệ sinh, chuẩn bị thức uống cho tiệc tối …)"
      ]
    ]
  ],
  [
    "09:30",
    "11:30",
    [
      [
        "10",
        "Sàn sân khấu, module sân khấu, bục nhị cấp (kích thước đúng theo BEO, kết cấu đảm bảo….)"
      ],
      [
        "11",
        "Các bố trí của bên tổ chức sự kiện (giàn khung treo đèn, màn sao, thảm đỏ, background, Booth, Standee,khu vực AT-AS…) phải hợp lý thẩm mỹ đảm bảo thông thoáng lối di chuyển cho việc phục vụ và đúng qui định về an toàn thoát hiểm ( LẦN 1 )"
      ],
      [
        "12",
        "Kiểm tra khăn bàn nhỏ, khăn bàn lớn, tấm lót nhựa"
      ],
      [
        "13",
        "Kiểm tra mặt bàn, chân bàn"
      ],
      [
        "14",
        "Kiểm tra mâm xoay gỗ"
      ],
      [
        "15",
        "Kiểm tra tủ hậu cần"
      ],
      [
        "16",
        "Kiểm tra bục phát biểu ( vệ sinh, tình trạng…)"
      ],
      [
        "17",
        "Kiểm tra bàn chủ tọa, thư ký, bàn để quà, thùng phiếu… (nếu có )"
      ],
      [
        "18",
        "Kiểm tra pháo hoa kim tuyến của event (nếu có)"
      ],
      [
        "19",
        "Kiểm tra xe bánh kem, vật dụng liên quan (nếu có)"
      ],
      [
        "20",
        "Kiểm tra vệ sinh sân khấu"
      ],
      [
        "21",
        "Hệ thống âm thanh, ánh sáng ( thuộc Gem Center hoặc thuộc đơn vị tổ chức sự kiện mang vào) được chuẩn bị đầy đủ đúng tiêu chuẩn"
      ],
      [
        "22",
        "Kiểm tra đèn Light Spot ( thuộc Gem Center hoặc thuộc đơn vị tổ chức sự kiện mang vào) ( hỗ trợ module nếu cần )"
      ],
      [
        "23",
        "Backdrop - Background (chính xác về nội dung, ngày tháng, tên Công Ty theo buổi tiệc, hình thức trình bày, chất liệu đảm bảo…)"
      ],
      [
        "24",
        "Kiểm tra tông màu hoa của sự kiện ( theo BEO )"
      ],
      [
        "25",
        "Kiểm tra hệ thông dây điện các loại phải đảm bảo an toàn, gọn gàng, thẩm mỹ ( LẦN 1 )"
      ],
      [
        "26",
        "Kiểm tra , bố trí khu vực rehersal cho khách hàng ( đặt table stand ) note: tuyệt đối không đặt vật dụng setup tại khu vực này"
      ]
    ]
  ],
  [
    "14:00",
    "15:00",
    [
      [
        "27",
        "Kiểm tra, hoàn tất bố trí vật dụng bàn tiệc trong sảnh ( theo tiêu chuẩn )"
      ],
      [
        "28",
        "Kiểm tra các loại hoa đúng tiêu chuẩn ( số lượng phù hợp )"
      ],
      [
        "29",
        "Kiểm tra tình trạng các ụ gỗ"
      ],
      [
        "30",
        "Kiểm tra micro trên bục phát biểu, số lượng micro không dây (nếu có )"
      ],
      [
        "31",
        "Kiểm tra Laiser-pointer, máy chiếu (nếu có)"
      ]
    ]
  ],
  [
    "15:00",
    "16:00",
    [
      [
        "32",
        "Các bố trí của bên tổ chức sự kiện (giàn khung treo đèn, màn sao, thảm đỏ, background, Booth, Standee,khu vực AT-AS…) phải hợp lý thẩm mỹ đảm bảo thông thoáng lối di chuyển cho việc phục vụ và đúng qui định về an toàn thoát hiểm ( LẦN 2 )"
      ],
      [
        "33",
        "Kiểm tra hệ thông dây điện các loại phải đảm bảo an toàn, gọn gàng, thẩm mỹ ( LẦN 2 )"
      ],
      [
        "34",
        "Kiểm tra vệ sinh sảnh,xung quanh sân khấu ( LẦN 2 )"
      ]
    ]
  ],
  [
    "16:00",
    "17:00",
    [
      [
        "35",
        "Kiểm tra hệ thống đèn, máy lạnh (tình trạng hoạt động đúng theo quy định)"
      ]
    ]
  ]
];

export const DAILY_AREAS = [
  ['foyer','FOYER - 5A',foyer],
  ['boh','HẬU CẦN SAU BẾP',boh],
  ['ballroom','BALLROOM',ballroom],
].map(([id,name,groups])=>({id,name,groups:groups.map(([start,end,items])=>({
  start,end,items:items.map(([number,text])=>({id:id+'_'+number,number,text,area:id,start,end}))
}))}));
export const dailyItems = DAILY_AREAS.flatMap(a=>a.groups.flatMap(g=>g.items));
export const dailyItemIds = new Set(dailyItems.map(i=>i.id));
export function validDailyDate(day) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))return false;
  const n=new Date(day+'T00:00:00Z');
  return Number.isFinite(n.getTime())&&n.toISOString().slice(0,10)===day&&day>='2000-01-01'&&day<='2099-12-31';
}
export function vietnamNow(date=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
    timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).formatToParts(date).map(p=>[p.type,p.value]));
  return {day:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
export function dailyStats(items, records, day, now=vietnamNow()){
  const s={total:items.length,pass:0,fail:0,pending:0,overdue:0};
  for(const item of items){
    const status=records[item.id]?.status;
    if(status==='pass'||status==='fail')s[status]++;
    else {s.pending++;if(day<now.day||(day===now.day&&now.time>=item.end))s.overdue++;}
  }
  return {...s,done:s.pass+s.fail};
}
export function timestampDate(value) {
  if(!value)return null;
  if(typeof value.toDate==='function')return value.toDate();
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date:null;
}
export function checkedLate(item, day, value){
  const date=timestampDate(value);
  if(!date)return false;
  const now=vietnamNow(date);
  return now.day>day||(now.day===day&&now.time>=item.end);
}
