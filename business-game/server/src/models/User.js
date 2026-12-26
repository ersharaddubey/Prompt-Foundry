import mongoose from "mongoose";
const schema=new mongoose.Schema({username:{type:String,required:true,minlength:2,maxlength:24},email:{type:String,required:true,unique:true,lowercase:true},mainUserId:{type:String,unique:true,sparse:true},avatar:{type:String,default:"default"},rating:{type:Number,default:1000},gamesPlayed:{type:Number,default:0},gamesWon:{type:Number,default:0},achievements:{type:[String],default:[]},chatBanned:{type:Boolean,default:false}},{timestamps:true});
export default mongoose.model("User",schema,"cityempire_users");
