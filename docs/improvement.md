# 29.12.2026:
Các nội dung sau tôi cần bổ xung ở mục chi tiết task: 
- Task phụ thuộc , sẽ cho chọn từ list task
- Hiện tại các field cần tạo cấu hình để chọn cho nhanh. vd: issue type (bug, feature, improvement, support, wishlist)
    - p-tags
    - p-url
    - p-created: (dùng cơ chế chọn từ calendar, hiển thị ra dạng date time format trong phần cấu hình, vd: tôi cấu hình 29.12.26 chẳng hạn). Ý là show ra dạng: 29.12.2026 (4days ago), mục đích tôi còn lọc phía trên
    - p-updated: tương tự như p-created
    - p-issue-types: cũng cho chọn và chỉ chọn 1 thôi 
    - các field sau cấu hình cùng 1 list (gọi là nhân viên và chỉ chọn 1 thôi)
      - developer, reporter, help people, tester, 
    - Bổ xung field: 
      - developer status: có nghĩa là trạng thái hoàn thành của developer, (cho định nghĩa tag trạng thái và chỉ chọn ở field input này) để có thể search luôn
      - link id: có nghĩa là task này đang ở cột nào của file excel tôi sẽ để vào để link khi làm việc đối tác
      - link tài liệu: nếu có dữ liệu có nghĩa là task này có tài liệu.
- Một số nội dung cần fix bugs & cải thiện:
  - Chổ editor khi nhập chi tiết task, dùng chrome hay nhảy bậy và tự tạo mới , không nhập được, trên firefox cũng vậy, bạn kiểm tra THẬT KỸ và không để lỗi xảy ra
  - Nhớ khi thêm các field mới thì cũng cho phép config để hiện thị field nào ra ngoài chổ list & kanban nhé.
