import ChatReport from "../models/ChatReport.js";
import{Router}from"express";import {score} from "../game/engine.js";import{auth}from"../middleware/auth.js";import Room from"../models/Room.js";import{createRoom,joinRoom,quitAndClone,resumeRoom,rematchRoom}from"../services/roomService.js";const r=Router();r.use(auth);
r.post("/",async(req,res,next)=>{try{res.status(201).json(await createRoom({board:req.body.board==="world"?"world":"india",mode:req.body.mode==="friends"?"friends":"online",matchLength:["quick","classic","empire"].includes(req.body.matchLength)?req.body.matchLength:"classic",user:req.user}));}catch(e){next(e);}});
r.post("/:code/join",async(req,res,next)=>{try{const room=await joinRoom(req.params.code,req.user);req.app.get("io")?.to(String(room._id)).emit("room:state",room);res.json(room);}catch(e){next(e);}});
r.post("/:id/rematch",async(req,res,next)=>{try{const{room,parent}=await rematchRoom(req.params.id,req.user);const io=req.app.get("io");if(parent)io?.to(String(parent._id)).emit("room:state",parent);io?.to(String(room._id)).emit("room:state",room);res.json(room);}catch(e){next(e);}});
r.get("/resume",async(req,res,next)=>{try{res.json(await resumeRoom(req.user._id));}catch(e){next(e);}});
r.get("/mine",async(req,res,next)=>{try{res.json(await Room.find({"members.userId":req.user._id,expiresAt:{$gt:new Date()}}).sort({lastActivityAt:-1}).limit(50));}catch(e){next(e);}});
r.get("/history",async(req,res,next)=>{try{
 const limit=Math.min(50,Math.max(1,Number(req.query.limit)||10));
 const rooms=await Room.find({"members.userId":req.user._id,status:"finished",expiresAt:{$gt:new Date()}}).sort({lastActivityAt:-1}).limit(limit);
 res.json(rooms.map(room=>{
  const state=room.state||{};
  const players=state.players||[];
  const standings=(state.finalStandings?.length?state.finalStandings:players.filter(p=>!p.bankrupt).map(p=>({userId:p.userId,name:p.name,netWorth:score(p,state.tiles||[])})).sort((a,b)=>b.netWorth-a.netWorth).map((p,i)=>({...p,rank:i+1})));
  const winner=players.find(p=>String(p.userId)===String(state.winnerId));
  return {roomId:String(room._id),roomCode:room.roomCode,board:room.board,matchLength:room.matchLength||"classic",winnerName:winner?.name||"No winner",completedAt:room.lastActivityAt,standings};
 }));
 }catch(e){next(e);}});
r.get("/:id",async(req,res,next)=>{try{const room=await Room.findById(req.params.id);if(!room)return res.status(404).json({message:"Room not found"});if(!room.members.some(m=>String(m.userId)===String(req.user._id)))return res.status(403).json({message:"Not a member"});res.json(room);}catch(e){next(e);}});
r.post("/:id/chat/:messageId/report",async(req,res,next)=>{try{
 const room=await Room.findById(req.params.id);
 if(!room||!room.members.some(m=>String(m.userId)===String(req.user._id)))return res.status(404).json({message:"Room not found"});
 const msg=(room.chat||[]).find(m=>m.id===req.params.messageId);
 if(!msg)return res.status(404).json({message:"Message not found"});
 const reporter=String(req.user._id);
 await ChatReport.updateOne({reporter,messageId:msg.id},{roomId:String(room._id),userId:msg.userId,username:msg.username,message:msg.message},{upsert:true});
 res.json({ok:true});
 }catch(e){next(e);}});
r.post("/:id/quit",async(req,res,next)=>{try{const p=await Room.findById(req.params.id);if(!p||!p.members.some(m=>String(m.userId)===String(req.user._id)&&m.status==="active"))return res.status(404).json({message:"Active membership not found"});const child=await quitAndClone(p._id,req.user._id);if(child){const io=req.app.get("io");for(const member of child.members)io?.to("user:"+String(member.userId)).emit("room:branch",child);}res.json({parentRoomId:p._id,childRoom:child,individualResume:true});}catch(e){next(e);}});
export default r;
