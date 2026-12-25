defect 改动 agent

1.提供context
（1）说明问题
（2）参考文件路径，用来缩小check的范围
（3）expect的表现，什么时候当作解决这个defect

2.启动local server自行测试改动
（1）启动服务用 npm run start:dev
（2）优先进入 /user/login
（3）进入提供的case链接（后面路由拼到当前启动的服务上）
（4）自行操作看log，不断重启服务调试修改的代码，直到问题解决

3.让我来操作
